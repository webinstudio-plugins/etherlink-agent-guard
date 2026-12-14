// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20Minimal, SafeERC20Minimal} from "./interfaces/IERC20Minimal.sol";
import {IAgentCapabilityRegistry} from "./interfaces/IAgentCapabilityRegistry.sol";

/**
 * @title AgentSessionGuard
 * @notice Non-custodial EIP-712 typed-data signed session policy guard for autonomous agents.
 * @dev Enforces:
 *      1. EIP-712 typed-data signature verified against dynamic `block.chainid` domain separator
 *         (prevents cross-chain replay across Etherlink 42793, Taiko 167000, Avalanche 43114).
 *      2. Per-transaction cap & true 24-hour rolling window spend cap (no UTC-midnight double-spend).
 *      3. Granular `(address target, bytes4 selector)` allowlist enforced on-chain.
 *      4. Strict monotonic nonce replay protection & operator policy epoch revocation.
 *      5. Instant operator / per-agent circuit-breaker freeze (withdrawals remain unlocked).
 *      6. Strictly isolated per-operator balances — zero pooled liquidity, zero DeFi yield/custody.
 */
contract AgentSessionGuard {
    using SafeERC20Minimal for IERC20Minimal;

    struct SessionPolicy {
        address operator;
        address agent;
        address token;
        uint256 maxPerTx;
        uint256 maxPer24h;
        uint64 validAfter;
        uint64 validUntil;
        uint64 policyEpoch;
    }

    struct SpendRecord {
        uint64 timestamp;
        uint192 amount;
    }

    bytes32 public constant EIP712_DOMAIN_TYPEHASH = keccak256(
        "EIP712Domain(string name,string version,uint256 chainId,address verifyingContract)"
    );
    bytes32 public constant NAME_HASH = keccak256("EtherlinkAgentGuard");
    bytes32 public constant VERSION_HASH = keccak256("1");
    bytes32 public constant SESSION_POLICY_TYPEHASH = keccak256(
        "SessionPolicy(address operator,address agent,address token,uint256 maxPerTx,uint256 maxPer24h,uint64 validAfter,uint64 validUntil,uint64 policyEpoch)"
    );

    bytes4 public constant ERC20_TRANSFER_SELECTOR = 0xa9059cbb;
    uint256 public constant ROLLING_WINDOW_SECONDS = 86_400;
    uint256 private constant SECP256K1N_HALF =
        0x7FFFFFFFFFFFFFFFFFFFFFFFFFFFFFFF5D576E7357A4501DDFE92F46681B20A0;

    IAgentCapabilityRegistry public immutable registry;
    uint256 private immutable _initialChainId;
    bytes32 private immutable _initialDomainSeparator;

    uint256 private _reentrancyLock = 1;

    // Isolated per-operator token balances (non-custodial; operator can withdraw at any time)
    mapping(address => mapping(address => uint256)) public operatorDeposits;

    // Granular (operator, agent, keccak256(target, selector)) allowlist
    mapping(address => mapping(address => mapping(bytes32 => bool))) private _selectorAllowlist;

    // Instant circuit breakers & policy epoch invalidation
    mapping(address => bool) public operatorFrozen;
    mapping(address => mapping(address => bool)) public agentFrozen;
    mapping(address => uint64) public operatorPolicyEpoch;

    // Strict monotonic nonces per (operator, agent)
    mapping(address => mapping(address => uint64)) public agentNonces;

    // Settled receipt registry for idempotent x402 verification
    mapping(bytes32 => bool) public settledReceipts;

    // Rolling 24h spend ring log per (operator, agent, token)
    mapping(address => mapping(address => mapping(address => SpendRecord[]))) private _spendHistory;
    mapping(address => mapping(address => mapping(address => uint256))) private _spendCursor;

    error ZeroAddress();
    error ZeroAmount();
    error ArrayLengthMismatch();
    error ReentrancyBlocked();
    error UnauthorizedCaller();
    error AgentInactiveOrMismatch();
    error OperatorCircuitBreakerActive();
    error AgentCircuitBreakerActive();
    error PolicyNotYetValid(uint64 validAfter, uint64 currentTimestamp);
    error PolicyExpired(uint64 validUntil, uint64 currentTimestamp);
    error PolicyEpochMismatch(uint64 expectedEpoch, uint64 providedEpoch);
    error InvalidSignatureLength();
    error MalleableSignatureS();
    error InvalidSignatureV();
    error InvalidSessionSignature();
    error TargetSelectorNotAllowed(address target, bytes4 selector);
    error ForbiddenCallTarget(address target);
    error InvalidCalldataSelector();
    error InvalidNonce(uint64 expectedNonce, uint64 providedNonce);
    error PerTxCapExceeded(uint256 requested, uint256 maxPerTx);
    error Rolling24hCapExceeded(uint256 projected24h, uint256 maxPer24h);
    error AmountOverflow192(uint256 amount);
    error InsufficientOperatorDeposit(uint256 available, uint256 required);
    error ExternalCallFailed(bytes revertData);

    event OperatorDeposited(address indexed operator, address indexed token, uint256 amount);
    event OperatorWithdrew(
        address indexed operator,
        address indexed token,
        address indexed to,
        uint256 amount
    );
    event TargetSelectorUpdated(
        address indexed operator,
        address indexed agent,
        address indexed target,
        bytes4 selector,
        bool allowed
    );
    event OperatorFreezeUpdated(address indexed operator, bool frozen);
    event AgentFreezeUpdated(address indexed operator, address indexed agent, bool frozen);
    event PolicyEpochBumped(address indexed operator, uint64 newEpoch);
    event GuardedPaymentExecuted(
        bytes32 indexed receiptHash,
        address indexed operator,
        address indexed agent,
        address token,
        address recipient,
        uint256 amount,
        uint64 nonce,
        bytes32 resourceHash,
        bytes32 x402RequestId
    );
    event GuardedCallExecuted(
        bytes32 indexed receiptHash,
        address indexed operator,
        address indexed agent,
        address target,
        bytes4 selector,
        address token,
        uint256 tokenBudget,
        uint64 nonce,
        bytes32 x402RequestId
    );

    modifier nonReentrant() {
        if (_reentrancyLock != 1) revert ReentrancyBlocked();
        _reentrancyLock = 2;
        _;
        _reentrancyLock = 1;
    }

    constructor(address registryAddress) {
        if (registryAddress == address(0)) revert ZeroAddress();
        registry = IAgentCapabilityRegistry(registryAddress);
        _initialChainId = block.chainid;
        _initialDomainSeparator = _computeDomainSeparator(block.chainid);
    }

    function domainSeparator() public view returns (bytes32) {
        if (block.chainid == _initialChainId) {
            return _initialDomainSeparator;
        }
        return _computeDomainSeparator(block.chainid);
    }

    function _computeDomainSeparator(uint256 chainId) private view returns (bytes32) {
        return keccak256(
            abi.encode(EIP712_DOMAIN_TYPEHASH, NAME_HASH, VERSION_HASH, chainId, address(this))
        );
    }

    function hashSessionPolicy(SessionPolicy calldata policy) public view returns (bytes32) {
        bytes32 structHash = keccak256(
            abi.encode(
                SESSION_POLICY_TYPEHASH,
                policy.operator,
                policy.agent,
                policy.token,
                policy.maxPerTx,
                policy.maxPer24h,
                policy.validAfter,
                policy.validUntil,
                policy.policyEpoch
            )
        );
        return keccak256(abi.encodePacked("\x19\x01", domainSeparator(), structHash));
    }

    function deposit(address token, uint256 amount) external nonReentrant {
        if (token == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        operatorDeposits[msg.sender][token] += amount;
        IERC20Minimal(token).safeTransferFrom(msg.sender, address(this), amount);

        emit OperatorDeposited(msg.sender, token, amount);
    }

    /**
     * @notice Non-custodial escape hatch: operator may withdraw their own deposit at any time,
     *         including while their circuit breaker is frozen or after agent revocation.
     */
    function withdraw(address token, uint256 amount, address to) external nonReentrant {
        if (token == address(0) || to == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        uint256 available = operatorDeposits[msg.sender][token];
        if (available < amount) revert InsufficientOperatorDeposit(available, amount);

        operatorDeposits[msg.sender][token] = available - amount;
        IERC20Minimal(token).safeTransfer(to, amount);

        emit OperatorWithdrew(msg.sender, token, to, amount);
    }

    function setTargetSelectorAllowed(
        address agent,
        address target,
        bytes4 selector,
        bool allowed
    ) external {
        if (agent == address(0) || target == address(0)) revert ZeroAddress();
        bytes32 key = keccak256(abi.encodePacked(target, selector));
        _selectorAllowlist[msg.sender][agent][key] = allowed;
        emit TargetSelectorUpdated(msg.sender, agent, target, selector, allowed);
    }

    function batchSetTargetSelectors(
        address agent,
        address[] calldata targets,
        bytes4[] calldata selectors,
        bool allowed
    ) external {
        if (agent == address(0)) revert ZeroAddress();
        uint256 len = targets.length;
        if (len != selectors.length) revert ArrayLengthMismatch();

        for (uint256 i = 0; i < len; ) {
            address target = targets[i];
            if (target == address(0)) revert ZeroAddress();
            bytes4 selector = selectors[i];
            bytes32 key = keccak256(abi.encodePacked(target, selector));
            _selectorAllowlist[msg.sender][agent][key] = allowed;
            emit TargetSelectorUpdated(msg.sender, agent, target, selector, allowed);
            unchecked {
                ++i;
            }
        }
    }

    function isTargetSelectorAllowed(
        address operator,
        address agent,
        address target,
        bytes4 selector
    ) public view returns (bool) {
        return _selectorAllowlist[operator][agent][keccak256(abi.encodePacked(target, selector))];
    }

    function setOperatorFrozen(bool frozen) external {
        operatorFrozen[msg.sender] = frozen;
        emit OperatorFreezeUpdated(msg.sender, frozen);
    }

    function setAgentFrozen(address agent, bool frozen) external {
        if (agent == address(0)) revert ZeroAddress();
        agentFrozen[msg.sender][agent] = frozen;
        emit AgentFreezeUpdated(msg.sender, agent, frozen);
    }

    function bumpPolicyEpoch() external returns (uint64 newEpoch) {
        newEpoch = operatorPolicyEpoch[msg.sender] + 1;
        operatorPolicyEpoch[msg.sender] = newEpoch;
        emit PolicyEpochBumped(msg.sender, newEpoch);
    }

    function getRolling24hSpend(
        address operator,
        address agent,
        address token
    ) external view returns (uint256 totalSpent) {
        SpendRecord[] storage records = _spendHistory[operator][agent][token];
        uint256 cursor = _spendCursor[operator][agent][token];
        uint256 len = records.length;
        uint256 cutoff =
            block.timestamp > ROLLING_WINDOW_SECONDS ? block.timestamp - ROLLING_WINDOW_SECONDS : 0;

        for (uint256 i = cursor; i < len; ) {
            if (uint256(records[i].timestamp) > cutoff) {
                totalSpent += uint256(records[i].amount);
            }
            unchecked {
                ++i;
            }
        }
    }

    /**
     * @notice Executes a bounded ERC-20 payment authorized by an EIP-712 operator SessionPolicy.
     *         Requires `(recipient, 0xa9059cbb)` to be explicitly allowlisted by `policy.operator`.
     */
    function executeGuardedPayment(
        SessionPolicy calldata policy,
        bytes calldata operatorSignature,
        address recipient,
        uint256 amount,
        uint64 expectedNonce,
        bytes32 resourceHash,
        bytes32 x402RequestId
    ) external nonReentrant returns (bytes32 receiptHash) {
        if (recipient == address(0) || policy.token == address(0)) revert ZeroAddress();
        if (amount == 0) revert ZeroAmount();

        _validateSessionAndAllowance(
            policy,
            operatorSignature,
            recipient,
            ERC20_TRANSFER_SELECTOR,
            amount,
            expectedNonce
        );

        uint256 available = operatorDeposits[policy.operator][policy.token];
        if (available < amount) revert InsufficientOperatorDeposit(available, amount);
        operatorDeposits[policy.operator][policy.token] = available - amount;

        receiptHash = keccak256(
            abi.encode(
                block.chainid,
                address(this),
                policy.operator,
                policy.agent,
                policy.token,
                recipient,
                amount,
                expectedNonce,
                resourceHash,
                x402RequestId
            )
        );
        settledReceipts[receiptHash] = true;

        emit GuardedPaymentExecuted(
            receiptHash,
            policy.operator,
            policy.agent,
            policy.token,
            recipient,
            amount,
            expectedNonce,
            resourceHash,
            x402RequestId
        );

        IERC20Minimal(policy.token).safeTransfer(recipient, amount);
    }

    /**
     * @notice Executes a bounded external contract call with strict `(target, bytes4 selector)` allowlist
     *         enforcement, EIP-712 session policy verification, optional bounded ERC-20 budget transfer,
     *         and reentrancy protection.
     */
    function executeGuardedCall(
        SessionPolicy calldata policy,
        bytes calldata operatorSignature,
        address target,
        bytes calldata callData,
        uint256 tokenBudget,
        uint64 expectedNonce,
        bytes32 x402RequestId
    ) external nonReentrant returns (bytes32 receiptHash, bytes memory returnData) {
        if (target == address(0) || policy.token == address(0)) revert ZeroAddress();
        if (target == address(this) || target == policy.token) revert ForbiddenCallTarget(target);
        if (callData.length < 4) revert InvalidCalldataSelector();

        bytes4 selector = bytes4(callData[:4]);

        _validateSessionAndAllowance(
            policy,
            operatorSignature,
            target,
            selector,
            tokenBudget,
            expectedNonce
        );

        if (tokenBudget > 0) {
            uint256 available = operatorDeposits[policy.operator][policy.token];
            if (available < tokenBudget) revert InsufficientOperatorDeposit(available, tokenBudget);
            operatorDeposits[policy.operator][policy.token] = available - tokenBudget;
        }

        receiptHash = _recordGuardedCall(
            policy,
            target,
            selector,
            tokenBudget,
            expectedNonce,
            x402RequestId
        );

        if (tokenBudget > 0) {
            IERC20Minimal(policy.token).safeTransfer(target, tokenBudget);
        }

        bool ok;
        (ok, returnData) = target.call(callData);
        if (!ok) {
            revert ExternalCallFailed(returnData);
        }
    }

    function _recordGuardedCall(
        SessionPolicy calldata policy,
        address target,
        bytes4 selector,
        uint256 tokenBudget,
        uint64 expectedNonce,
        bytes32 x402RequestId
    ) private returns (bytes32 receiptHash) {
        receiptHash = keccak256(
            abi.encode(
                block.chainid,
                address(this),
                policy.operator,
                policy.agent,
                target,
                selector,
                policy.token,
                tokenBudget,
                expectedNonce,
                x402RequestId
            )
        );
        settledReceipts[receiptHash] = true;

        emit GuardedCallExecuted(
            receiptHash,
            policy.operator,
            policy.agent,
            target,
            selector,
            policy.token,
            tokenBudget,
            expectedNonce,
            x402RequestId
        );
    }

    function _validateSessionAndAllowance(
        SessionPolicy calldata policy,
        bytes calldata operatorSignature,
        address target,
        bytes4 selector,
        uint256 amount,
        uint64 expectedNonce
    ) private {
        if (msg.sender != policy.agent && msg.sender != policy.operator) {
            revert UnauthorizedCaller();
        }
        if (
            !registry.isAgentActive(policy.agent) ||
            registry.operatorOf(policy.agent) != policy.operator
        ) {
            revert AgentInactiveOrMismatch();
        }
        if (operatorFrozen[policy.operator]) revert OperatorCircuitBreakerActive();
        if (agentFrozen[policy.operator][policy.agent]) revert AgentCircuitBreakerActive();

        uint64 nowTs = uint64(block.timestamp);
        if (nowTs < policy.validAfter) revert PolicyNotYetValid(policy.validAfter, nowTs);
        if (nowTs > policy.validUntil) revert PolicyExpired(policy.validUntil, nowTs);

        uint64 currentEpoch = operatorPolicyEpoch[policy.operator];
        if (policy.policyEpoch != currentEpoch) {
            revert PolicyEpochMismatch(currentEpoch, policy.policyEpoch);
        }

        _verifyOperatorSignature(policy, operatorSignature);

        if (!isTargetSelectorAllowed(policy.operator, policy.agent, target, selector)) {
            revert TargetSelectorNotAllowed(target, selector);
        }

        uint64 currentNonce = agentNonces[policy.operator][policy.agent];
        if (expectedNonce != currentNonce) {
            revert InvalidNonce(currentNonce, expectedNonce);
        }
        agentNonces[policy.operator][policy.agent] = currentNonce + 1;

        if (amount > 0) {
            if (amount > policy.maxPerTx) revert PerTxCapExceeded(amount, policy.maxPerTx);
            if (amount > type(uint192).max) revert AmountOverflow192(amount);

            _recordRolling24hSpend(policy.operator, policy.agent, policy.token, amount, policy.maxPer24h);
        }
    }

    function _recordRolling24hSpend(
        address operator,
        address agent,
        address token,
        uint256 amount,
        uint256 maxPer24h
    ) private {
        SpendRecord[] storage records = _spendHistory[operator][agent][token];
        uint256 cursor = _spendCursor[operator][agent][token];
        uint256 len = records.length;
        uint256 cutoff =
            block.timestamp > ROLLING_WINDOW_SECONDS ? block.timestamp - ROLLING_WINDOW_SECONDS : 0;

        while (cursor < len && uint256(records[cursor].timestamp) <= cutoff) {
            unchecked {
                ++cursor;
            }
        }
        _spendCursor[operator][agent][token] = cursor;

        uint256 rollingSum = 0;
        for (uint256 i = cursor; i < len; ) {
            rollingSum += uint256(records[i].amount);
            unchecked {
                ++i;
            }
        }

        uint256 projected = rollingSum + amount;
        if (projected > maxPer24h) {
            revert Rolling24hCapExceeded(projected, maxPer24h);
        }

        // Safe cast verified above (amount <= type(uint192).max)
        records.push(SpendRecord({timestamp: uint64(block.timestamp), amount: uint192(amount)}));
    }

    function _verifyOperatorSignature(
        SessionPolicy calldata policy,
        bytes calldata sig
    ) private view {
        if (sig.length != 65) revert InvalidSignatureLength();

        bytes32 r;
        bytes32 s;
        uint8 v;
        assembly {
            r := calldataload(sig.offset)
            s := calldataload(add(sig.offset, 32))
            v := byte(0, calldataload(add(sig.offset, 64)))
        }
        if (v < 27) {
            v += 27;
        }
        if (v != 27 && v != 28) revert InvalidSignatureV();
        if (uint256(s) > SECP256K1N_HALF) revert MalleableSignatureS();

        bytes32 digest = hashSessionPolicy(policy);
        address recovered = ecrecover(digest, v, r, s);
        if (recovered == address(0) || recovered != policy.operator) {
            revert InvalidSessionSignature();
        }
    }
}

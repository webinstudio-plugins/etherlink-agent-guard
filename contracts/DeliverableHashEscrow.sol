// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IERC20Minimal, SafeERC20Minimal} from "./interfaces/IERC20Minimal.sol";
import {IAgentCapabilityRegistry} from "./interfaces/IAgentCapabilityRegistry.sol";

/**
 * @title DeliverableHashEscrow
 * @notice Non-custodial per-job deterministic milestone escrow with:
 *         - Exact 0-dust basis-point fee & payout math (`workerPayout + fee == amount`, always).
 *         - Cryptographic `bytes32 deliverableSha256` attestation & on-chain `sha256` preimage check.
 *         - Anti-ghosting timeout release protecting workers from silent clients.
 *         - Bilateral dispute freeze & 0-dust arbiter split (`worker + client + fee == amount`, always).
 */
contract DeliverableHashEscrow {
    using SafeERC20Minimal for IERC20Minimal;

    enum JobStatus {
        NONE,
        FUNDED,
        SUBMITTED,
        DISPUTED,
        RELEASED,
        REFUNDED,
        RESOLVED
    }

    struct EscrowJob {
        address client;
        address worker;
        address arbiter;
        address token;
        uint256 amount;
        uint16 feeBps;
        uint64 submitDeadline;
        uint64 reviewWindowSec;
        uint64 submittedAt;
        bytes32 specHash;
        bytes32 deliverableSha256;
        bytes32 deliverableUriHash;
        JobStatus status;
    }

    uint16 public constant BPS_DENOMINATOR = 10_000;
    uint16 public constant MAX_FEE_BPS = 1_000; // Hard 10% protocol fee ceiling

    IAgentCapabilityRegistry public immutable registry;
    address public immutable feeRecipient;

    uint256 public nextJobId = 1;
    uint256 private _reentrancyLock = 1;

    mapping(uint256 => EscrowJob) private _jobs;

    error ZeroAddress();
    error ZeroAmount();
    error InvalidFeeBps(uint16 provided, uint16 maxAllowed);
    error InvalidDeadline();
    error InvalidReviewWindow();
    error ZeroDigest();
    error WorkerNotActiveAgent();
    error ReentrancyBlocked();
    error JobNotFound(uint256 jobId);
    error InvalidJobStatus(JobStatus expected, JobStatus actual);
    error UnauthorizedCaller();
    error SubmitDeadlinePassed(uint64 deadline, uint64 currentTs);
    error SubmitDeadlineNotPassed(uint64 deadline, uint64 currentTs);
    error ReviewWindowNotElapsed(uint64 unlockTs, uint64 currentTs);
    error InvalidSplitBps(uint16 workerShareBps);

    event JobFunded(
        uint256 indexed jobId,
        address indexed client,
        address indexed worker,
        address arbiter,
        address token,
        uint256 amount,
        uint16 feeBps,
        bytes32 specHash
    );
    event DeliverableSubmitted(
        uint256 indexed jobId,
        address indexed worker,
        bytes32 indexed deliverableSha256,
        bytes32 deliverableUriHash,
        uint64 submittedAt
    );
    event JobReleased(
        uint256 indexed jobId,
        address indexed worker,
        uint256 workerPayout,
        uint256 feeAmount,
        bool viaTimeout
    );
    event JobRefunded(uint256 indexed jobId, address indexed client, uint256 refundAmount);
    event DisputeFrozen(uint256 indexed jobId, address indexed triggeredBy, bytes32 reasonHash);
    event DisputeResolved(
        uint256 indexed jobId,
        address indexed arbiter,
        uint16 workerShareBps,
        uint256 workerPayout,
        uint256 clientRefund,
        uint256 feeAmount
    );

    modifier nonReentrant() {
        if (_reentrancyLock != 1) revert ReentrancyBlocked();
        _reentrancyLock = 2;
        _;
        _reentrancyLock = 1;
    }

    constructor(address registryAddress, address feeRecipientAddress) {
        if (registryAddress == address(0) || feeRecipientAddress == address(0)) {
            revert ZeroAddress();
        }
        registry = IAgentCapabilityRegistry(registryAddress);
        feeRecipient = feeRecipientAddress;
    }

    function createAndFundJob(
        address worker,
        address arbiter,
        address token,
        uint256 amount,
        uint16 feeBps,
        uint64 submitDeadline,
        uint64 reviewWindowSec,
        bytes32 specHash
    ) external nonReentrant returns (uint256 jobId) {
        if (worker == address(0) || arbiter == address(0) || token == address(0)) {
            revert ZeroAddress();
        }
        if (amount == 0) revert ZeroAmount();
        if (feeBps > MAX_FEE_BPS) revert InvalidFeeBps(feeBps, MAX_FEE_BPS);
        if (submitDeadline <= uint64(block.timestamp)) revert InvalidDeadline();
        if (reviewWindowSec < 60) revert InvalidReviewWindow();
        if (specHash == bytes32(0)) revert ZeroDigest();
        if (!registry.isAgentActive(worker)) revert WorkerNotActiveAgent();

        jobId = nextJobId++;
        _jobs[jobId] = EscrowJob({
            client: msg.sender,
            worker: worker,
            arbiter: arbiter,
            token: token,
            amount: amount,
            feeBps: feeBps,
            submitDeadline: submitDeadline,
            reviewWindowSec: reviewWindowSec,
            submittedAt: 0,
            specHash: specHash,
            deliverableSha256: bytes32(0),
            deliverableUriHash: bytes32(0),
            status: JobStatus.FUNDED
        });

        IERC20Minimal(token).safeTransferFrom(msg.sender, address(this), amount);

        emit JobFunded(jobId, msg.sender, worker, arbiter, token, amount, feeBps, specHash);
    }

    function submitDeliverable(
        uint256 jobId,
        bytes32 deliverableSha256,
        bytes32 deliverableUriHash
    ) external {
        EscrowJob storage job = _jobs[jobId];
        if (job.status == JobStatus.NONE) revert JobNotFound(jobId);
        if (job.status != JobStatus.FUNDED) revert InvalidJobStatus(JobStatus.FUNDED, job.status);
        if (msg.sender != job.worker) revert UnauthorizedCaller();
        if (deliverableSha256 == bytes32(0) || deliverableUriHash == bytes32(0)) {
            revert ZeroDigest();
        }
        uint64 nowTs = uint64(block.timestamp);
        if (nowTs > job.submitDeadline) revert SubmitDeadlinePassed(job.submitDeadline, nowTs);

        job.deliverableSha256 = deliverableSha256;
        job.deliverableUriHash = deliverableUriHash;
        job.submittedAt = nowTs;
        job.status = JobStatus.SUBMITTED;

        emit DeliverableSubmitted(jobId, msg.sender, deliverableSha256, deliverableUriHash, nowTs);
    }

    function verifyDeliverablePreimage(
        uint256 jobId,
        bytes calldata deliverableBytes
    ) external view returns (bool) {
        EscrowJob storage job = _jobs[jobId];
        if (job.deliverableSha256 == bytes32(0)) return false;
        return sha256(deliverableBytes) == job.deliverableSha256;
    }

    function approveAndRelease(uint256 jobId) external nonReentrant {
        EscrowJob storage job = _jobs[jobId];
        if (job.status == JobStatus.NONE) revert JobNotFound(jobId);
        if (job.status != JobStatus.SUBMITTED) {
            revert InvalidJobStatus(JobStatus.SUBMITTED, job.status);
        }
        if (msg.sender != job.client) revert UnauthorizedCaller();

        _settleRelease(jobId, job, false);
    }

    /**
     * @notice Anti-ghosting protection: if client neither approves nor freezes a dispute before
     *         `submittedAt + reviewWindowSec`, worker deterministically claims exact 0-dust payout.
     */
    function claimTimeoutRelease(uint256 jobId) external nonReentrant {
        EscrowJob storage job = _jobs[jobId];
        if (job.status == JobStatus.NONE) revert JobNotFound(jobId);
        if (job.status != JobStatus.SUBMITTED) {
            revert InvalidJobStatus(JobStatus.SUBMITTED, job.status);
        }
        if (msg.sender != job.worker) revert UnauthorizedCaller();

        uint64 unlockTs = job.submittedAt + job.reviewWindowSec;
        uint64 nowTs = uint64(block.timestamp);
        if (nowTs < unlockTs) revert ReviewWindowNotElapsed(unlockTs, nowTs);

        _settleRelease(jobId, job, true);
    }

    function claimDeadlineRefund(uint256 jobId) external nonReentrant {
        EscrowJob storage job = _jobs[jobId];
        if (job.status == JobStatus.NONE) revert JobNotFound(jobId);
        if (job.status != JobStatus.FUNDED) revert InvalidJobStatus(JobStatus.FUNDED, job.status);
        if (msg.sender != job.client) revert UnauthorizedCaller();

        uint64 nowTs = uint64(block.timestamp);
        if (nowTs <= job.submitDeadline) {
            revert SubmitDeadlineNotPassed(job.submitDeadline, nowTs);
        }

        uint256 refundAmount = job.amount;
        job.status = JobStatus.REFUNDED;

        IERC20Minimal(job.token).safeTransfer(job.client, refundAmount);
        emit JobRefunded(jobId, job.client, refundAmount);
    }

    function freezeDispute(uint256 jobId, bytes32 reasonHash) external {
        EscrowJob storage job = _jobs[jobId];
        if (job.status == JobStatus.NONE) revert JobNotFound(jobId);
        if (job.status != JobStatus.SUBMITTED) {
            revert InvalidJobStatus(JobStatus.SUBMITTED, job.status);
        }
        if (msg.sender != job.client && msg.sender != job.worker) {
            revert UnauthorizedCaller();
        }
        if (reasonHash == bytes32(0)) revert ZeroDigest();

        job.status = JobStatus.DISPUTED;
        emit DisputeFrozen(jobId, msg.sender, reasonHash);
    }

    /**
     * @notice Exact 0-dust dispute settlement:
     *         `feeAmount = (amount * feeBps) / 10_000`
     *         `distributable = amount - feeAmount`
     *         `workerPayout = (distributable * workerShareBps) / 10_000`
     *         `clientRefund = distributable - workerPayout`
     *         Guarantees `workerPayout + clientRefund + feeAmount == amount` with 0 wei dust.
     */
    function resolveDispute(uint256 jobId, uint16 workerShareBps) external nonReentrant {
        EscrowJob storage job = _jobs[jobId];
        if (job.status == JobStatus.NONE) revert JobNotFound(jobId);
        if (job.status != JobStatus.DISPUTED) {
            revert InvalidJobStatus(JobStatus.DISPUTED, job.status);
        }
        if (msg.sender != job.arbiter) revert UnauthorizedCaller();
        if (workerShareBps > BPS_DENOMINATOR) revert InvalidSplitBps(workerShareBps);

        uint256 feeAmount = (job.amount * uint256(job.feeBps)) / uint256(BPS_DENOMINATOR);
        uint256 distributable = job.amount - feeAmount;
        uint256 workerPayout = (distributable * uint256(workerShareBps)) / uint256(BPS_DENOMINATOR);
        uint256 clientRefund = distributable - workerPayout;

        job.status = JobStatus.RESOLVED;

        IERC20Minimal token = IERC20Minimal(job.token);
        if (workerPayout > 0) token.safeTransfer(job.worker, workerPayout);
        if (clientRefund > 0) token.safeTransfer(job.client, clientRefund);
        if (feeAmount > 0) token.safeTransfer(feeRecipient, feeAmount);

        emit DisputeResolved(jobId, msg.sender, workerShareBps, workerPayout, clientRefund, feeAmount);
    }

    function getJob(uint256 jobId) external view returns (EscrowJob memory) {
        return _jobs[jobId];
    }

    function _settleRelease(uint256 jobId, EscrowJob storage job, bool viaTimeout) private {
        uint256 feeAmount = (job.amount * uint256(job.feeBps)) / uint256(BPS_DENOMINATOR);
        uint256 workerPayout = job.amount - feeAmount;

        job.status = JobStatus.RELEASED;

        IERC20Minimal token = IERC20Minimal(job.token);
        if (workerPayout > 0) token.safeTransfer(job.worker, workerPayout);
        if (feeAmount > 0) token.safeTransfer(feeRecipient, feeAmount);

        emit JobReleased(jobId, job.worker, workerPayout, feeAmount, viaTimeout);
    }
}

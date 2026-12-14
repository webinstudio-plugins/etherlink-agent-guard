// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {IAgentCapabilityRegistry} from "./interfaces/IAgentCapabilityRegistry.sol";

/**
 * @title AgentCapabilityRegistry
 * @notice Lightweight ERC-8004 compatible agent manifest & verifiable audit-root anchor.
 * @dev Strictly non-custodial developer safety registry designed for Tezos Etherlink (42793),
 *      Taiko Alethia (167000), and Avalanche C-Chain (43114). Holds zero user funds.
 */
contract AgentCapabilityRegistry is IAgentCapabilityRegistry {
    struct AgentManifest {
        address operator;
        bytes32 capabilityHash;
        bytes32 ed25519PubKeyHash;
        string manifestUri;
        uint64 registeredAt;
        uint64 updatedAt;
        bool active;
        bool revoked;
    }

    struct AuditRootAnchor {
        bytes32 chainHeadSha256;
        bytes32 ed25519PubKeyHash;
        uint64 entryCount;
        uint64 anchoredAt;
    }

    mapping(address => AgentManifest) private _manifests;
    mapping(address => AuditRootAnchor) private _auditRoots;
    mapping(address => uint256) public operatorAgentCount;

    error ZeroAddress();
    error AlreadyRegistered();
    error AgentNotRegistered();
    error NotAgentOperator();
    error NotOperatorOrActiveAgent();
    error AgentAlreadyRevoked();
    error EmptyManifestUri();
    error ZeroDigest();
    error AuditCountNotMonotonic(uint64 previousCount, uint64 providedCount);

    event AgentRegistered(
        address indexed agent,
        address indexed operator,
        bytes32 indexed capabilityHash,
        bytes32 ed25519PubKeyHash,
        string manifestUri
    );

    event AgentManifestUpdated(
        address indexed agent,
        address indexed operator,
        bytes32 indexed capabilityHash,
        bytes32 ed25519PubKeyHash,
        string manifestUri
    );

    event AgentStatusChanged(address indexed agent, address indexed operator, bool active);
    event AgentRevoked(address indexed agent, address indexed operator, uint64 revokedAt);

    event AuditRootAnchored(
        address indexed agent,
        address indexed submitter,
        bytes32 indexed chainHeadSha256,
        bytes32 ed25519PubKeyHash,
        uint64 entryCount,
        uint64 anchoredAt
    );

    function registerAgent(
        address agent,
        string calldata manifestUri,
        bytes32 capabilityHash,
        bytes32 ed25519PubKeyHash
    ) external {
        if (agent == address(0)) revert ZeroAddress();
        if (bytes(manifestUri).length == 0) revert EmptyManifestUri();
        if (capabilityHash == bytes32(0) || ed25519PubKeyHash == bytes32(0)) revert ZeroDigest();
        if (_manifests[agent].operator != address(0)) revert AlreadyRegistered();

        uint64 nowTs = uint64(block.timestamp);
        _manifests[agent] = AgentManifest({
            operator: msg.sender,
            capabilityHash: capabilityHash,
            ed25519PubKeyHash: ed25519PubKeyHash,
            manifestUri: manifestUri,
            registeredAt: nowTs,
            updatedAt: nowTs,
            active: true,
            revoked: false
        });
        operatorAgentCount[msg.sender] += 1;

        emit AgentRegistered(agent, msg.sender, capabilityHash, ed25519PubKeyHash, manifestUri);
    }

    function updateManifest(
        address agent,
        string calldata manifestUri,
        bytes32 capabilityHash,
        bytes32 ed25519PubKeyHash
    ) external {
        AgentManifest storage m = _manifests[agent];
        if (m.operator == address(0)) revert AgentNotRegistered();
        if (m.operator != msg.sender) revert NotAgentOperator();
        if (m.revoked) revert AgentAlreadyRevoked();
        if (bytes(manifestUri).length == 0) revert EmptyManifestUri();
        if (capabilityHash == bytes32(0) || ed25519PubKeyHash == bytes32(0)) revert ZeroDigest();

        m.manifestUri = manifestUri;
        m.capabilityHash = capabilityHash;
        m.ed25519PubKeyHash = ed25519PubKeyHash;
        m.updatedAt = uint64(block.timestamp);

        emit AgentManifestUpdated(agent, msg.sender, capabilityHash, ed25519PubKeyHash, manifestUri);
    }

    function setAgentActive(address agent, bool active) external {
        AgentManifest storage m = _manifests[agent];
        if (m.operator == address(0)) revert AgentNotRegistered();
        if (m.operator != msg.sender) revert NotAgentOperator();
        if (m.revoked) revert AgentAlreadyRevoked();

        m.active = active;
        m.updatedAt = uint64(block.timestamp);

        emit AgentStatusChanged(agent, msg.sender, active);
    }

    function revokeAgent(address agent) external {
        AgentManifest storage m = _manifests[agent];
        if (m.operator == address(0)) revert AgentNotRegistered();
        if (m.operator != msg.sender) revert NotAgentOperator();
        if (m.revoked) revert AgentAlreadyRevoked();

        uint64 nowTs = uint64(block.timestamp);
        m.active = false;
        m.revoked = true;
        m.updatedAt = nowTs;

        emit AgentRevoked(agent, msg.sender, nowTs);
    }

    function anchorAuditRoot(
        address agent,
        bytes32 chainHeadSha256,
        uint64 entryCount
    ) external {
        AgentManifest storage m = _manifests[agent];
        if (m.operator == address(0)) revert AgentNotRegistered();
        if (m.revoked) revert AgentAlreadyRevoked();

        bool isOperator = (msg.sender == m.operator);
        bool isActiveAgent = (msg.sender == agent && m.active);
        if (!isOperator && !isActiveAgent) revert NotOperatorOrActiveAgent();
        if (chainHeadSha256 == bytes32(0)) revert ZeroDigest();

        AuditRootAnchor storage prev = _auditRoots[agent];
        if (entryCount <= prev.entryCount) {
            revert AuditCountNotMonotonic(prev.entryCount, entryCount);
        }

        uint64 nowTs = uint64(block.timestamp);
        _auditRoots[agent] = AuditRootAnchor({
            chainHeadSha256: chainHeadSha256,
            ed25519PubKeyHash: m.ed25519PubKeyHash,
            entryCount: entryCount,
            anchoredAt: nowTs
        });

        emit AuditRootAnchored(
            agent,
            msg.sender,
            chainHeadSha256,
            m.ed25519PubKeyHash,
            entryCount,
            nowTs
        );
    }

    function isAgentActive(address agent) external view override returns (bool) {
        AgentManifest storage m = _manifests[agent];
        return m.operator != address(0) && m.active && !m.revoked;
    }

    function operatorOf(address agent) external view override returns (address) {
        return _manifests[agent].operator;
    }

    function getAgentManifest(address agent) external view returns (AgentManifest memory) {
        return _manifests[agent];
    }

    function latestAuditRoot(address agent)
        external
        view
        override
        returns (
            bytes32 chainHeadSha256,
            bytes32 ed25519PubKeyHash,
            uint64 entryCount,
            uint64 anchoredAt
        )
    {
        AuditRootAnchor storage root = _auditRoots[agent];
        return (root.chainHeadSha256, root.ed25519PubKeyHash, root.entryCount, root.anchoredAt);
    }
}

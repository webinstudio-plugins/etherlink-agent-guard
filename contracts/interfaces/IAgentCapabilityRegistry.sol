// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

interface IAgentCapabilityRegistry {
    function isAgentActive(address agent) external view returns (bool);
    function operatorOf(address agent) external view returns (address);
    function latestAuditRoot(address agent)
        external
        view
        returns (
            bytes32 chainHeadSha256,
            bytes32 ed25519PubKeyHash,
            uint64 entryCount,
            uint64 anchoredAt
        );
}

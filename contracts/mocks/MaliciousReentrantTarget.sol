// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

/**
 * @title MaliciousReentrantTarget
 * @notice Real EVM security test target used to verify AgentSessionGuard's reentrancy lock
 *         and `(target, bytes4 selector)` allowlist enforcement in EthereumJS EVM.
 */
contract MaliciousReentrantTarget {
    uint256 public benignCalls;
    bool public lastReentrantBlocked;

    function benignAction(uint256 value) external returns (uint256) {
        benignCalls += 1;
        return value * 2;
    }

    function forbiddenAdminAction() external pure returns (bool) {
        return true;
    }

    /**
     * @notice Attempts to re-enter `guard` with arbitrary calldata (e.g. withdraw / executeGuardedPayment).
     *         Bubbles up the inner revert so callers observe the exact `ReentrancyBlocked()` selector.
     */
    function attackReenter(address guard, bytes calldata reentryCalldata) external {
        (bool ok, bytes memory ret) = guard.call(reentryCalldata);
        if (!ok) {
            lastReentrantBlocked = true;
            assembly {
                revert(add(ret, 32), mload(ret))
            }
        }
    }
}

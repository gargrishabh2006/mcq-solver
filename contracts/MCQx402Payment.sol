// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

/**
 * @title MCQx402Payment
 * @author Etheric MCQ Extension
 * @notice x402 micropayment contract — users pay 0.001 ETH to unlock a batch of 20 API requests.
 *         Payment is made by sending ETH directly to this contract (no ABI call needed).
 *         The receive() fallback handles payment, tracks remaining requests per user,
 *         and emits an event the extension can verify.
 */
contract MCQx402Payment {

    // ── State ─────────────────────────────────────────────────────────────────
    address public owner;
    uint256 public constant BATCH_PRICE      = 0.001 ether; // price per batch
    uint256 public constant REQUESTS_PER_BATCH = 20;        // requests per payment

    mapping(address => uint256) public requestsRemaining;
    mapping(address => uint256) public totalBatchesPurchased;
    mapping(address => uint256) public totalPaidWei;

    // ── Events ────────────────────────────────────────────────────────────────
    event BatchPurchased(
        address indexed user,
        uint256 amountPaid,
        uint256 requestsGranted,
        uint256 timestamp
    );
    event FundsWithdrawn(address indexed owner, uint256 amount);

    // ── Constructor ───────────────────────────────────────────────────────────
    constructor() {
        owner = msg.sender;
    }

    // ── Payment Entry Point ───────────────────────────────────────────────────
    /**
     * @notice Send exactly 0.001 ETH to this contract to unlock 20 API requests.
     *         The extension calls `eth_sendTransaction` with `to = contractAddress`,
     *         `value = 0.001 ETH`, and empty `data` — which triggers this function.
     */
    receive() external payable {
        require(
            msg.value == BATCH_PRICE,
            "MCQx402: Send exactly 0.001 ETH to unlock a batch of 20 requests"
        );

        requestsRemaining[msg.sender]     += REQUESTS_PER_BATCH;
        totalBatchesPurchased[msg.sender] += 1;
        totalPaidWei[msg.sender]          += msg.value;

        emit BatchPurchased(
            msg.sender,
            msg.value,
            REQUESTS_PER_BATCH,
            block.timestamp
        );

        // Forward payment to owner immediately
        payable(owner).transfer(msg.value);
    }

    // ── View Helpers ──────────────────────────────────────────────────────────
    /// @notice How many requests remain for a given user address.
    function getRequestsRemaining(address user) external view returns (uint256) {
        return requestsRemaining[user];
    }

    /// @notice Total batches purchased by a user.
    function getBatchesPurchased(address user) external view returns (uint256) {
        return totalBatchesPurchased[user];
    }

    // ── Admin ─────────────────────────────────────────────────────────────────
    /// @notice Owner can sweep any accidentally held balance.
    function withdraw() external {
        require(msg.sender == owner, "MCQx402: caller is not owner");
        uint256 balance = address(this).balance;
        require(balance > 0, "MCQx402: nothing to withdraw");
        payable(owner).transfer(balance);
        emit FundsWithdrawn(owner, balance);
    }

    /// @notice Transfer ownership.
    function transferOwnership(address newOwner) external {
        require(msg.sender == owner, "MCQx402: caller is not owner");
        require(newOwner != address(0), "MCQx402: zero address");
        owner = newOwner;
    }
}

import { Contract, JsonRpcProvider, Wallet } from 'ethers';
import { ARC_RPC, ARC_USDC } from './config';
import type { Sender } from './engine';

const ERC20 = [
  'function transfer(address to, uint256 amount) returns (bool)',
  'function balanceOf(address owner) view returns (uint256)',
];

/** Sends USDC on Arc from the dedicated payout wallet. Returns the transaction hash once it is confirmed. */
export function createArcSender(privateKey: string): Sender {
  return async (to, amountMicro) => {
    const provider = new JsonRpcProvider(ARC_RPC, 5042);
    const wallet = new Wallet(privateKey, provider);
    const usdc = new Contract(ARC_USDC, ERC20, wallet);
    const amount = BigInt(amountMicro);
    const balance: bigint = await usdc.balanceOf(wallet.address);
    if (balance < amount) throw new Error('Payout wallet balance is too low');
    const tx = await usdc.transfer(to, amount);
    const receipt = await tx.wait();
    if (!receipt || receipt.status !== 1) throw new Error('Payout transaction failed');
    return tx.hash as string;
  };
}

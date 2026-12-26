import { boardMetadata, BoardPage } from "../BoardPage";

export const metadata = boardMetadata("receiving");

export default function Receiving() {
  return <BoardPage board="receiving" />;
}

import { boardMetadata, BoardPage } from "../BoardPage";

export const metadata = boardMetadata("rushing");

export default function Rushing() {
  return <BoardPage board="rushing" />;
}

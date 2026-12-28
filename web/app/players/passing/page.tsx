import { boardMetadata, BoardPage } from "../BoardPage";

export const metadata = boardMetadata("passing");

export default function Passing() {
  return <BoardPage board="passing" />;
}

import { boardMetadata, BoardPage } from "../BoardPage";

export const metadata = boardMetadata("defense");

export default function Defense() {
  return <BoardPage board="defense" />;
}

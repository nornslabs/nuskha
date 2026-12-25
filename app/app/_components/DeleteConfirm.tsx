import { Button } from "@/components/design/Button";
import { Sheet } from "@/components/design/Sheet";
import { TEXT } from "@/lib/text";

type DeleteConfirmProps = {
  open: boolean;
  title: string;
  /** What will be gone. */
  sentence: string;
  keep: string;
  onKeep: () => void;
  onDelete: () => void;
};

/** Asked before anything is deleted (R3.9). Back and Escape keep it. */
export function DeleteConfirm({ open, title, sentence, keep, onKeep, onDelete }: DeleteConfirmProps) {
  return (
    <Sheet open={open} onClose={onKeep} title={title}>
      <p>{sentence}</p>
      <Button variant="tint" onClick={onDelete}>{TEXT.saved.delete}</Button>
      <Button variant="text" onClick={onKeep}>{keep}</Button>
    </Sheet>
  );
}

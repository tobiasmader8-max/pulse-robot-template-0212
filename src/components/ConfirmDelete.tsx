import type { ReactNode } from "react";
import * as Alert from "@radix-ui/react-alert-dialog";

interface Props {
  title: string;
  description: string;
  onConfirm: () => void;
  children: ReactNode;
  /** Label of the confirming button; red unless `destructive` is false. */
  confirmLabel?: string;
  destructive?: boolean;
}

/** iOS-style alert with a destructive confirmation. */
export default function ConfirmDelete({ title, description, onConfirm, children, confirmLabel = "Löschen", destructive = true }: Props) {
  return (
    <Alert.Root>
      <Alert.Trigger asChild>{children}</Alert.Trigger>
      <Alert.Portal>
        <Alert.Overlay className="sheet-overlay fixed inset-0 z-50 bg-black/40" />
        <Alert.Content className="alert-box material fixed inset-0 z-50 m-auto h-fit w-[270px] overflow-hidden rounded-[14px] text-center shadow-2xl">
          <div className="px-4 pb-4 pt-5">
            <Alert.Title className="text-[17px] font-semibold leading-tight">{title}</Alert.Title>
            <Alert.Description className="mt-1 text-[13px] leading-snug">{description}</Alert.Description>
          </div>
          <div className="grid grid-cols-2 border-t border-border/70">
            <Alert.Cancel className="h-11 border-r border-border/70 text-[17px] text-primary active:bg-secondary">
              Abbrechen
            </Alert.Cancel>
            <Alert.Action
              onClick={onConfirm}
              className={`${destructive ? "text-danger" : "text-primary"} h-11 text-[17px] font-semibold active:bg-secondary`}
            >
              {confirmLabel}
            </Alert.Action>
          </div>
        </Alert.Content>
      </Alert.Portal>
    </Alert.Root>
  );
}

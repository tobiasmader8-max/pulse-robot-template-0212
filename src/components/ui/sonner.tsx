import { Toaster as Sonner } from "sonner"

type ToasterProps = React.ComponentProps<typeof Sonner>

const Toaster = (props: ToasterProps) => (
  <Sonner
    theme="system"
    position="top-center"
    duration={2200}
    // An open sheet disables pointer events on the page; toasts must stay tappable (e.g. "Rückgängig").
    style={{ pointerEvents: "auto" }}
    toastOptions={{
      classNames: {
        toast:
          "!rounded-2xl !border-0 !bg-card !text-foreground !shadow-[0_8px_30px_rgba(0,0,0,0.18)] !text-[15px] !font-medium",
      },
    }}
    {...props}
  />
)

export { Toaster }

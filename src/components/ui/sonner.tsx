import { Toaster as Sonner } from "sonner"

type ToasterProps = React.ComponentProps<typeof Sonner>

const Toaster = (props: ToasterProps) => (
  <Sonner
    theme="system"
    position="top-center"
    duration={2200}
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

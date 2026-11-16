import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "inline-flex select-none items-center justify-center gap-1.5 whitespace-nowrap rounded-full text-[17px] font-semibold disabled:pointer-events-none [&_svg]:pointer-events-none [&_svg]:size-[18px] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "glass-prominent",
        destructive: "glass-prominent [--tint:var(--destructive)]",
        outline: "glass text-primary",
        secondary: "glass text-primary",
        ghost: "text-primary font-normal transition-opacity active:opacity-60 disabled:opacity-40",
        link: "text-primary font-normal transition-opacity active:opacity-60 disabled:opacity-40",
      },
      size: {
        default: "h-11 px-5",
        sm: "tap h-[36px] px-4 text-[15px]",
        lg: "h-[52px] px-6",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button"
    return (
      <Comp
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        {...props}
      />
    )
  }
)
Button.displayName = "Button"

export { Button, buttonVariants }

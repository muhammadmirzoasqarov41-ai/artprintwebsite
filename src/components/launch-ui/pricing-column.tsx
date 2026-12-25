/**
 * Adapted from Launch UI (https://github.com/launch-ui/launch-ui)
 * Copyright (c) 2024 Mikolaj Dobrucki — MIT License
 */
import type { ReactNode } from 'react';
import * as React from 'react';
import Link from 'next/link';
import { cva, type VariantProps } from 'class-variance-authority';
import { CircleCheckBig } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const pricingColumnVariants = cva(
  'relative flex flex-col gap-6 overflow-hidden rounded-2xl p-6 sm:p-8',
  {
    variants: {
      variant: {
        default: 'lui-glass-1',
        glow: 'lui-glass-2',
        'glow-brand': 'lui-glass-3',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface PricingColumnProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof pricingColumnVariants> {
  name: string;
  icon?: ReactNode;
  description: string;
  priceDisplay: string;
  currencyUnit: string;
  billingCycleLabel: string;
  billingNote?: string;
  priceNote: string;
  cta: {
    label: string;
    href: string;
  };
  features: string[];
}

function PricingColumn({
  name,
  icon,
  description,
  priceDisplay,
  currencyUnit,
  billingCycleLabel,
  billingNote,
  priceNote,
  cta,
  features,
  variant,
  className,
  ...props
}: PricingColumnProps) {
  return (
    <div className={cn(pricingColumnVariants({ variant, className }))} {...props}>
      <hr
        className={cn(
          'pointer-events-none absolute left-[10%] top-0 h-px w-[80%] border-0',
          variant === 'glow-brand'
            ? 'lui-pricing-top-rule'
            : 'bg-gradient-to-r from-transparent via-foreground/25 to-transparent'
        )}
      />
      {variant === 'glow-brand' ? (
        <div
          aria-hidden="true"
          className="lui-pricing-aura pointer-events-none absolute -top-24 left-1/2 h-40 w-[120%] -translate-x-1/2 rounded-[50%] blur-3xl"
        />
      ) : null}

      <div className="relative z-10 flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <h3 className="flex items-center gap-2 text-lg font-bold tracking-tight text-foreground">
            {icon ? <span className="text-primary">{icon}</span> : null}
            <span>{name}</span>
          </h3>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        </header>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
            <span className="font-mono text-4xl font-bold tracking-tight tabular-nums text-foreground sm:text-5xl">
              {priceDisplay}
            </span>
            <span className="text-sm font-medium text-muted-foreground">
              {currencyUnit}
            </span>
          </div>
          <div className="flex flex-col gap-0.5 text-xs text-muted-foreground">
            <span className="font-medium text-foreground">{billingCycleLabel}</span>
            {billingNote ? <span>{billingNote}</span> : null}
          </div>
        </div>

        <Button asChild size="lg" className="w-full sm:w-auto sm:self-start">
          <Link href={cta.href}>{cta.label}</Link>
        </Button>

        <p className="text-xs leading-relaxed text-muted-foreground">{priceNote}</p>
        <hr className="border-border" />
      </div>

      <ul className="relative z-10 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2.5 text-sm text-foreground">
            <CircleCheckBig className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" />
            <span>{feature}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export { PricingColumn, pricingColumnVariants };

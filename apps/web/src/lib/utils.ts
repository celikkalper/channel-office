import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Joins class names; of two that set the same thing the last one counts. */
export const cn = (...inputs: ClassValue[]) => twMerge(clsx(inputs));

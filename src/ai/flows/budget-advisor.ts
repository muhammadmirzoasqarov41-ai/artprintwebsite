
// budget-advisor.ts
'use server';

/**
 * @fileOverview AI-powered budget advisor flow that analyzes user spending habits and provides personalized budget adjustments.
 *
 * - budgetAdvisor - A function that suggests budget adjustments based on user spending.
 * - BudgetAdvisorInput - The input type for the budgetAdvisor function.
 * - BudgetAdvisorOutput - The return type for the budgetAdvisor function.
 */

import {ai} from '@/ai/genkit';
import {z} from 'genkit';
import type { CurrencyCode } from '@/lib/currencyUtils';
import { DEFAULT_CURRENCY } from '@/lib/currencyUtils';
import { categoryLabel } from '@/lib/localization';

const BudgetAdvisorInputSchema = z.object({
  income: z.number().describe('Total monthly income.'),
  expenses: z
    .array(
      z.object({
        category: z.string().describe('Category of the expense.'),
        amount: z.number().describe('Amount spent in the category.'),
      })
    )
    .describe('List of expenses with category and amount.'),
  financialGoals: z.string().describe('The users financial goals'),
  currencyCode: z.custom<CurrencyCode>().optional().default(DEFAULT_CURRENCY).describe('The currency code for the amounts (e.g., USD, EUR).'),
});
export type BudgetAdvisorInput = z.infer<typeof BudgetAdvisorInputSchema>;

const BudgetAdvisorOutputSchema = z.object({
  suggestions: z
    .array(z.string())
    .describe('AI-powered suggestions for budget adjustments.'),
});
export type BudgetAdvisorOutput = z.infer<typeof BudgetAdvisorOutputSchema>;

export async function budgetAdvisor(input: BudgetAdvisorInput): Promise<BudgetAdvisorOutput> {
  return budgetAdvisorFlow(input);
}

const prompt = ai.definePrompt({
  name: 'budgetAdvisorPrompt',
  input: {schema: BudgetAdvisorInputSchema},
  output: {schema: BudgetAdvisorOutputSchema},
  prompt: `Siz shaxsiy moliya boʻyicha maslahatchisiz. Foydalanuvchining daromadi, xarajatlari va moliyaviy maqsadlarini tahlil qilib, byudjetni yaxshilash boʻyicha amaliy tavsiyalar bering. Javobni faqat oʻzbek tilida, lotin yozuvida yozing. Barcha summalar {{currencyCode}} valyutasida.

Oylik daromad: {{income}}
Xarajatlar:
{{#each expenses}}
  - Toifa: {{this.category}}, summa: {{this.amount}}
{{/each}}
Moliyaviy maqsadlar: {{financialGoals}}

Xarajatni kamaytirish yoki mablagʻni samaraliroq taqsimlash mumkin boʻlgan yoʻnalishlarga eʼtibor qarating. Har bir tavsiya aniq, foydali va dalda beruvchi boʻlsin. Faqat tavsiyalar roʻyxatini qaytaring.`
});

const budgetAdvisorFlow = ai.defineFlow(
  {
    name: 'budgetAdvisorFlow',
    inputSchema: BudgetAdvisorInputSchema,
    outputSchema: BudgetAdvisorOutputSchema,
  },
  async input => {
    const localizedInput = {
      ...input,
      expenses: input.expenses.map((expense) => ({
        ...expense,
        category: categoryLabel(expense.category),
      })),
    };
    const {output} = await prompt(localizedInput);
    return output!;
  }
);

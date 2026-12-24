import { LLMAdapter } from "../llm/adapter.ts";

export interface GbpReviewInput {
  tenantId: string;
  businessName: string;
  reviewerName: string;
  rating: number;
  comment: string;
}

export async function draftGbpReviewReply(input: GbpReviewInput): Promise<string> {
  const llm = new LLMAdapter();
  const res = await llm.generate({
    tenantId: input.tenantId,
    messages: [
      {
        role: "system",
        content: `You draft warm, SEO-friendly Google Business Profile review replies for ${input.businessName}. Keep under 45 words. For 1-3 star reviews, apologize and invite them to DM/call directly without exposing sensitive info.`,
      },
      {
        role: "user",
        content: `Reviewer: ${input.reviewerName}\nRating: ${input.rating}/5\nComment: "${input.comment}"`,
      },
    ],
    maxOutputTokens: 120,
  });
  return res.text;
}

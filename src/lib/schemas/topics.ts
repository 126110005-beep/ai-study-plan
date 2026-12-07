import { z } from "zod";

export const extractedTopicsSchema = z
  .object({
    units: z
      .array(
        z.object({
          title: z.string().trim().min(1).max(160),
          topics: z
            .array(
              z.object({
                name: z.string().trim().min(1).max(200),
                subtopics: z.array(z.string().trim().min(1).max(200)).max(30),
                difficulty: z.number().int().min(1).max(5),
                estimatedHours: z.number().positive().max(1000),
              }),
            )
            .max(100),
        }),
      )
      .max(100),
  })
  .superRefine((value, context) => {
    const topicCount = value.units.reduce(
      (total, unit) => total + unit.topics.length,
      0,
    );
    if (topicCount === 0 || topicCount > 200) {
      context.addIssue({
        code: "custom",
        message: "Expected between 1 and 200 topics.",
      });
    }
  });

export const paperFrequencySchema = z.object({
  frequencies: z
    .array(
      z.object({
        topicName: z.string().trim().min(1).max(200),
        frequencyCount: z.number().int().min(0).max(10000),
      }),
    )
    .max(500),
});

export type ExtractedTopics = z.infer<typeof extractedTopicsSchema>;
export type PaperFrequencies = z.infer<typeof paperFrequencySchema>;

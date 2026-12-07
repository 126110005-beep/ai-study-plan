import { describe, expect, it } from "vitest";
import {
  planStudySchedule,
  type PlannerInput,
  type PlannerTopic,
} from "../src/lib/planner";

const topics: PlannerTopic[] = [
  {
    id: "cell-biology",
    name: "Cell biology",
    difficulty: 4,
    estimatedHours: 3,
    frequencyCount: 6,
  },
  {
    id: "genetics",
    name: "Genetics",
    difficulty: 2,
    estimatedHours: 2,
    frequencyCount: 1,
  },
];

function input(overrides: Partial<PlannerInput> = {}): PlannerInput {
  return {
    topics,
    startDate: "2026-12-01",
    examDate: "2026-12-20",
    dailyHours: 2,
    daysOff: [0],
    ...overrides,
  };
}

describe("planStudySchedule", () => {
  it("is deterministic and schedules work only on available pre-exam days", () => {
    const first = planStudySchedule(input());
    const second = planStudySchedule(input());

    expect(first).toEqual(second);
    for (const day of first.days) {
      expect(day.date).not.toBe("2026-12-20");
      if (!day.isAvailable) expect(day.tasks).toHaveLength(0);
    }
    expect(first.days.flatMap((day) => day.tasks).every((task) => task.minutes > 0)).toBe(true);
  });

  it("weights study time using difficulty and past-paper frequency", () => {
    const result = planStudySchedule(
      input({
        topics: [
          { id: "lower", name: "Lower", difficulty: 1, estimatedHours: 1, frequencyCount: 0 },
          { id: "higher", name: "Higher", difficulty: 5, estimatedHours: 1, frequencyCount: 10 },
        ],
        dailyHours: 5,
      }),
    );
    const studyMinutes = new Map<string, number>();
    for (const task of result.days.flatMap((day) => day.tasks)) {
      if (task.type === "study") {
        studyMinutes.set(
          task.topicId,
          (studyMinutes.get(task.topicId) ?? 0) + task.minutes,
        );
      }
    }

    expect(studyMinutes.get("higher")).toBeGreaterThan(studyMinutes.get("lower") ?? 0);
  });

  it("reserves the final available days for revision and adds spaced review", () => {
    const result = planStudySchedule(input());
    const availableDays = result.days.filter((day) => day.isAvailable);
    const revisionDays = availableDays.slice(-3);
    const firstCellStudy = result.days
      .flatMap((day) => day.tasks)
      .filter((task) => task.topicId === "cell-biology" && task.type === "study")
      .map((task) => task.date)
      .sort()[0];

    expect(revisionDays.length).toBe(3);
    expect(
      revisionDays.every((day) =>
        day.tasks.every((task) => task.type !== "study"),
      ),
    ).toBe(true);
    expect(
      topics.every((topic) =>
        revisionDays.some((day) =>
          day.tasks.some(
            (task) =>
              task.topicId === topic.id && task.type === "final_revision",
          ),
        ),
      ),
    ).toBe(true);
    expect(
      result.days.every(
        (day) =>
          day.tasks.reduce((total, task) => total + task.minutes, 0) <= 120,
      ),
    ).toBe(true);
    expect(firstCellStudy).toBeDefined();
    const cellSpacedReview = result.days
      .flatMap((day) => day.tasks)
      .find(
        (task) =>
          task.topicId === "cell-biology" && task.type === "spaced_revision",
      );
    expect(cellSpacedReview).toBeDefined();
    expect(
      Date.parse(`${cellSpacedReview?.date}T00:00:00Z`) -
        Date.parse(`${firstCellStudy}T00:00:00Z`),
    ).toBeGreaterThanOrEqual(3 * 24 * 60 * 60 * 1000);
  });

  it("reports the exact study-hour shortfall when the exam is too close", () => {
    const result = planStudySchedule(
      input({
        startDate: "2026-12-01",
        examDate: "2026-12-02",
        topics: [
          { id: "one", name: "One", difficulty: 3, estimatedHours: 3, frequencyCount: 0 },
        ],
        dailyHours: 1,
      }),
    );

    expect(result.availableStudyMinutes).toBe(0);
    expect(result.scheduledStudyMinutes).toBe(0);
    expect(result.shortfallMinutes).toBe(result.requiredStudyMinutes);
    expect(result.warnings.some((warning) => warning.includes("more hours"))).toBe(true);
  });

  it("warns when there are zero available days", () => {
    const result = planStudySchedule(
      input({
        startDate: "2026-12-06",
        examDate: "2026-12-08",
        daysOff: [0, 1, 2, 3, 4, 5, 6],
      }),
    );

    expect(result.days.every((day) => day.tasks.length === 0)).toBe(true);
    expect(result.warnings).toContain(
      "There are no available study days before the exam date.",
    );
  });

  it("warns when daily study time is very low", () => {
    const result = planStudySchedule(input({ dailyHours: 0.25 }));

    expect(result.warnings).toContain(
      "Daily study time is very low; increase it for a more usable plan.",
    );
  });

  it("preserves completed work and subtracts it from the topic's remaining study", () => {
    const completedTask = {
      id: "completed-task-id",
      topicId: "cell-biology",
      topicName: "Cell biology",
      date: "2026-11-30",
      minutes: 60,
      type: "study" as const,
      title: "Study: Cell biology",
    };
    const result = planStudySchedule(
      input({
        startDate: "2026-12-01",
        topics: [
          { id: "cell-biology", name: "Cell biology", difficulty: 1, estimatedHours: 2, frequencyCount: 0 },
        ],
        completedTasks: [completedTask],
      }),
    );

    expect(result.preservedTasks).toEqual([completedTask]);
    expect(result.requiredStudyMinutes).toBe(60);
  });

  it("rejects invalid date ranges and invalid day-off values", () => {
    expect(() =>
      planStudySchedule(input({ startDate: "2026-02-30" })),
    ).toThrow(RangeError);
    expect(() => planStudySchedule(input({ daysOff: [7] }))).toThrow(RangeError);
  });
});

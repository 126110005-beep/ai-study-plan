export type StudyTaskType = "study" | "spaced_revision" | "final_revision";

export type PlannerTopic = {
  id: string;
  name: string;
  difficulty: number;
  estimatedHours: number;
  frequencyCount: number;
};

export type PlannedTask = {
  id: string;
  topicId: string;
  topicName: string;
  date: string;
  minutes: number;
  type: StudyTaskType;
  title: string;
};

export type PlannedDay = {
  date: string;
  isAvailable: boolean;
  tasks: PlannedTask[];
};

export type PlannerInput = {
  topics: PlannerTopic[];
  startDate: string;
  examDate: string;
  dailyHours: number;
  daysOff: number[];
  completedTasks?: PlannedTask[];
};

export type PlannerResult = {
  days: PlannedDay[];
  preservedTasks: PlannedTask[];
  requiredStudyMinutes: number;
  scheduledStudyMinutes: number;
  availableStudyMinutes: number;
  shortfallMinutes: number;
  warnings: string[];
};

type TopicWork = {
  topic: PlannerTopic;
  remainingMinutes: number;
  priority: number;
  scheduledMinutes: number;
};

const MINUTES_PER_DAY = 24 * 60;

function parseIsoDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    throw new RangeError(`Invalid calendar date: ${value}`);
  }
  const date = new Date(`${value}T00:00:00.000Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) {
    throw new RangeError(`Invalid calendar date: ${value}`);
  }
  return date;
}

function toIsoDate(date: Date) {
  return date.toISOString().slice(0, 10);
}

function addDays(date: string, days: number) {
  const result = parseIsoDate(date);
  result.setUTCDate(result.getUTCDate() + days);
  return toIsoDate(result);
}

function topicPriority(topic: PlannerTopic) {
  const difficultyWeight = 1 + (topic.difficulty - 1) * 0.15;
  const frequencyWeight = 1 + Math.min(Math.log1p(topic.frequencyCount), Math.log1p(20)) * 0.2;
  return difficultyWeight * frequencyWeight;
}

function weightedMinutes(topic: PlannerTopic) {
  return Math.ceil(topic.estimatedHours * 60 * topicPriority(topic));
}

function makeTask(
  topic: PlannerTopic,
  date: string,
  minutes: number,
  type: StudyTaskType,
  sequence: number,
): PlannedTask {
  const label =
    type === "study"
      ? "Study"
      : type === "spaced_revision"
        ? "Spaced review"
        : "Final review";
  return {
    id: `generated:${type}:${topic.id}:${date}:${sequence}`,
    topicId: topic.id,
    topicName: topic.name,
    date,
    minutes,
    type,
    title: `${label}: ${topic.name}`,
  };
}

function validateInput(input: PlannerInput) {
  const start = parseIsoDate(input.startDate);
  const exam = parseIsoDate(input.examDate);
  if (exam < start) {
    throw new RangeError("The exam date must be on or after the plan start date.");
  }
  if (!Number.isFinite(input.dailyHours) || input.dailyHours <= 0) {
    throw new RangeError("Daily study hours must be greater than zero.");
  }
  if (input.dailyHours * 60 > MINUTES_PER_DAY) {
    throw new RangeError("Daily study hours cannot exceed 24 hours.");
  }
  if (
    input.daysOff.some(
      (day) => !Number.isInteger(day) || day < 0 || day > 6,
    )
  ) {
    throw new RangeError("Days off must be integers from 0 (Sunday) to 6 (Saturday).");
  }
  if (new Set(input.topics.map((topic) => topic.id)).size !== input.topics.length) {
    throw new RangeError("Each topic must have a unique ID.");
  }
  if (
    input.topics.some(
      (topic) =>
        !topic.id ||
        !topic.name.trim() ||
        !Number.isInteger(topic.difficulty) ||
        topic.difficulty < 1 ||
        topic.difficulty > 5 ||
        !Number.isFinite(topic.estimatedHours) ||
        topic.estimatedHours <= 0 ||
        !Number.isInteger(topic.frequencyCount) ||
        topic.frequencyCount < 0,
    )
  ) {
    throw new RangeError("Each topic needs a name, valid difficulty, hours, and frequency.");
  }
}

function distributeStudyWork(
  work: TopicWork[],
  budget: number,
) {
  const active = work.filter((item) => item.remainingMinutes > 0);
  const minimumPerTopic = active.length > 0 && budget >= active.length * 15 ? 15 : 0;
  let remainingBudget = budget;

  if (minimumPerTopic > 0) {
    for (const item of [...active].sort((a, b) => b.priority - a.priority)) {
      const allocation = Math.min(minimumPerTopic, item.remainingMinutes, remainingBudget);
      item.scheduledMinutes += allocation;
      item.remainingMinutes -= allocation;
      remainingBudget -= allocation;
    }
  }

  while (remainingBudget > 0) {
    const next = active
      .filter((item) => item.remainingMinutes > 0)
      .sort((a, b) => {
        const scoreA = a.priority * a.remainingMinutes;
        const scoreB = b.priority * b.remainingMinutes;
        return scoreB - scoreA || a.topic.id.localeCompare(b.topic.id);
      })[0];
    if (!next) break;
    const allocation = Math.min(30, next.remainingMinutes, remainingBudget);
    next.scheduledMinutes += allocation;
    next.remainingMinutes -= allocation;
    remainingBudget -= allocation;
  }
}

export function planStudySchedule(input: PlannerInput): PlannerResult {
  validateInput(input);

  const start = parseIsoDate(input.startDate);
  const exam = parseIsoDate(input.examDate);
  const dailyMinutes = Math.floor(input.dailyHours * 60);
  const daysOff = new Set(input.daysOff);
  const days: PlannedDay[] = [];

  for (const date = new Date(start); date < exam; date.setUTCDate(date.getUTCDate() + 1)) {
    const isoDate = toIsoDate(date);
    days.push({
      date: isoDate,
      isAvailable: !daysOff.has(date.getUTCDay()),
      tasks: [],
    });
  }

  const availableDays = days.filter((day) => day.isAvailable);
  const revisionDayCount =
    availableDays.length >= 6 ? 3 : availableDays.length >= 3 ? 2 : availableDays.length > 0 ? 1 : 0;
  const revisionDays = availableDays.slice(availableDays.length - revisionDayCount);
  const studyDays = availableDays.slice(0, availableDays.length - revisionDayCount);
  const revisionDayDates = new Set(revisionDays.map((day) => day.date));
  const preservedTasks = [...(input.completedTasks ?? [])];
  const completedStudyByTopic = new Map<string, number>();
  const occupiedMinutes = new Map<string, number>();

  for (const task of preservedTasks) {
    parseIsoDate(task.date);
    if (!Number.isInteger(task.minutes) || task.minutes <= 0) {
      throw new RangeError("Completed tasks must have a positive duration.");
    }
    if (
      task.type !== "study" &&
      task.type !== "spaced_revision" &&
      task.type !== "final_revision"
    ) {
      throw new RangeError("Completed tasks must have a supported task type.");
    }
    if (task.type === "study") {
      completedStudyByTopic.set(
        task.topicId,
        (completedStudyByTopic.get(task.topicId) ?? 0) + task.minutes,
      );
    }
    occupiedMinutes.set(
      task.date,
      (occupiedMinutes.get(task.date) ?? 0) + task.minutes,
    );
  }

  const topicWork: TopicWork[] = input.topics.map((topic) => {
    const totalMinutes = weightedMinutes(topic);
    const completedMinutes = completedStudyByTopic.get(topic.id) ?? 0;
    return {
      topic,
      remainingMinutes: Math.max(0, totalMinutes - completedMinutes),
      priority: topicPriority(topic),
      scheduledMinutes: 0,
    };
  });
  const requiredStudyMinutes = topicWork.reduce(
    (total, item) => total + item.remainingMinutes,
    0,
  );
  const studyBuffer = Math.min(30, Math.floor(dailyMinutes * 0.2));
  const studyCapacityByDate = new Map(
    studyDays.map((day) => [
      day.date,
      Math.max(
        0,
        dailyMinutes -
          studyBuffer -
          Math.min(dailyMinutes, occupiedMinutes.get(day.date) ?? 0),
      ),
    ]),
  );
  const availableStudyMinutes = [...studyCapacityByDate.values()].reduce(
    (total, minutes) => total + minutes,
    0,
  );

  distributeStudyWork(topicWork, availableStudyMinutes);

  const firstStudyDate = new Map<string, string>();
  for (const topic of input.topics) {
    const completedDates = preservedTasks
      .filter((task) => task.topicId === topic.id && task.type === "study")
      .map((task) => task.date)
      .sort();
    if (completedDates[0]) firstStudyDate.set(topic.id, completedDates[0]);
  }

  let sequence = 0;
  for (const item of topicWork) {
    let remaining = item.scheduledMinutes;
    if (remaining <= 0) continue;

    for (const day of studyDays) {
      if (remaining <= 0) break;
      let available = studyCapacityByDate.get(day.date) ?? 0;
      while (available > 0 && remaining > 0) {
        const minutes = Math.min(60, available, remaining);
        day.tasks.push(makeTask(item.topic, day.date, minutes, "study", sequence++));
        if (!firstStudyDate.has(item.topic.id)) {
          firstStudyDate.set(item.topic.id, day.date);
        }
        available -= minutes;
        remaining -= minutes;
      }
      studyCapacityByDate.set(day.date, available);
    }
  }

  const revisionCapacity = new Map(
    revisionDays.map((day) => [
      day.date,
      Math.max(0, dailyMinutes - Math.min(dailyMinutes, occupiedMinutes.get(day.date) ?? 0)),
    ]),
  );
  const priorityTopics = [...input.topics].sort(
    (a, b) =>
      topicPriority(b) - topicPriority(a) || a.id.localeCompare(b.id),
  );
  let missedFinalRevision = false;

  for (const topic of priorityTopics) {
    let remaining = Math.min(20, dailyMinutes);
    for (const day of revisionDays) {
      if (remaining <= 0) break;
      const available = revisionCapacity.get(day.date) ?? 0;
      if (available <= 0) continue;
      const minutes = Math.min(remaining, available);
      day.tasks.push(
        makeTask(topic, day.date, minutes, "final_revision", sequence++),
      );
      revisionCapacity.set(day.date, available - minutes);
      remaining -= minutes;
    }
    if (remaining > 0) missedFinalRevision = true;
  }

  let missedSpacedRevision = false;
  for (const topic of priorityTopics) {
    const studiedOn = firstStudyDate.get(topic.id);
    if (!studiedOn) {
      missedSpacedRevision = true;
      continue;
    }
    const targetDate = addDays(studiedOn, 3);
    const candidates = availableDays
      .filter((day) => day.date > studiedOn)
      .sort((a, b) => {
        const aIsTargetOrLater = a.date >= targetDate;
        const bIsTargetOrLater = b.date >= targetDate;
        if (aIsTargetOrLater !== bIsTargetOrLater) {
          return aIsTargetOrLater ? -1 : 1;
        }
        return a.date.localeCompare(b.date);
      });

    const selectedDay = candidates.find((day) => {
      const remaining =
        revisionDayDates.has(day.date)
          ? revisionCapacity.get(day.date) ?? 0
          : Math.max(
              0,
              dailyMinutes -
                Math.min(dailyMinutes, occupiedMinutes.get(day.date) ?? 0) -
                day.tasks.reduce((total, task) => total + task.minutes, 0),
            );
      return remaining >= 15;
    });
    if (!selectedDay) {
      missedSpacedRevision = true;
      continue;
    }

    if (revisionDayDates.has(selectedDay.date)) {
      const remaining = revisionCapacity.get(selectedDay.date) ?? 0;
      selectedDay.tasks.push(
        makeTask(topic, selectedDay.date, 15, "spaced_revision", sequence++),
      );
      revisionCapacity.set(selectedDay.date, remaining - 15);
    } else {
      selectedDay.tasks.push(
        makeTask(topic, selectedDay.date, 15, "spaced_revision", sequence++),
      );
    }
  }

  const scheduledStudyMinutes = topicWork.reduce(
    (total, item) => total + item.scheduledMinutes,
    0,
  );
  const shortfallMinutes = Math.max(
    0,
    requiredStudyMinutes - scheduledStudyMinutes,
  );
  const warnings: string[] = [];

  if (availableDays.length === 0) {
    warnings.push("There are no available study days before the exam date.");
  }
  if (dailyMinutes < 30) {
    warnings.push("Daily study time is very low; increase it for a more usable plan.");
  }
  if (shortfallMinutes > 0) {
    warnings.push(
      `The syllabus needs about ${(shortfallMinutes / 60).toFixed(1)} more hours than fit before the exam.`,
    );
  }
  if (missedFinalRevision) {
    warnings.push("There was not enough time to reserve a final review slot for every topic.");
  }
  if (missedSpacedRevision) {
    warnings.push("There was not enough time for a spaced-revision slot for every topic.");
  }

  return {
    days,
    preservedTasks,
    requiredStudyMinutes,
    scheduledStudyMinutes,
    availableStudyMinutes,
    shortfallMinutes,
    warnings,
  };
}

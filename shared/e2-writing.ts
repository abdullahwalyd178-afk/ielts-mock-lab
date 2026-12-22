import type { SpeakingSet, WritingTask } from "./types";

export const e2WritingTasks: WritingTask[] = [
  {
    task: 1,
    minutes: 20,
    minWords: 150,
    prompt:
      "The chart below shows the percentage of employees in four industries who worked from home for most of the week, in 2019 and in 2024.\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.",
    chart: {
      kind: "bar",
      title: "Employees working from home most of the week, by industry",
      unit: "% of employees",
      categories: ["Finance", "Technology", "Manufacturing", "Hospitality"],
      series: [
        { name: "2019", values: [9, 22, 4, 2] },
        { name: "2024", values: [38, 61, 11, 5] },
      ],
    },
    guidance: [
      "Write at least 150 words. You have about 20 minutes for this task.",
      "Report the data only: no opinions, no reasons for the changes.",
      "Group the industries: the two that rose sharply, the two that stayed low. Mention the highest and lowest figures and the scale of the change.",
      "Do not list every number. Select the ones that support your overview.",
    ],
  },
  {
    task: 2,
    minutes: 40,
    minWords: 250,
    prompt:
      "Some people believe governments should spend money on public transport instead of building new roads. Others argue that new roads are necessary for economic growth.\n\nDiscuss both views and give your own opinion.",
    guidance: [
      "Write at least 250 words. You have about 40 minutes for this task.",
      "Both views need a fair paragraph each, with a reason and an example, before your own position.",
      "Your position should be clear in the introduction and consistent to the end.",
      "Leave two minutes to check articles, plurals and verb forms.",
    ],
  },
];

export const e2Speaking: SpeakingSet = {
  part1: {
    topic: "Introduction and interview (4–5 minutes)",
    questions: [
      "Let's talk about food. Do you enjoy cooking?",
      "What is the first dish you learned to make?",
      "Do you eat out often? Why, or why not?",
      "Now let's talk about where you study. Do you prefer working alone or with other people?",
      "What do you do when you cannot concentrate?",
      "And what about travelling? How do you usually get around your city?",
      "Is there a journey you make regularly that you enjoy?",
    ],
  },
  part2: {
    cue: "Describe a place you go to when you want to relax.\n\nYou should say:\n• where it is\n• how often you go there\n• what you do there\nand explain why it helps you relax.",
    points: ["where it is", "how often you go there", "what you do there", "why it helps you relax"],
    prepSeconds: 60,
    speakSeconds: 120,
  },
  part3: {
    topic: "Discussion (4–5 minutes)",
    questions: [
      "Why do you think people find it difficult to relax in cities?",
      "Are quiet public spaces a luxury or a necessity? Why?",
      "Some people say young people have forgotten how to be bored. Do you agree?",
      "How has technology changed the way people rest?",
      "Should employers be responsible for helping workers switch off?",
    ],
  },
};

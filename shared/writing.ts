import type { SpeakingSet, WritingTask } from "./types";

export const writingTasks: WritingTask[] = [
  {
    task: 1,
    minutes: 20,
    minWords: 150,
    prompt:
      "The chart below shows the percentage of people in four age groups who used a public library at least once a month, in 2010 and in 2023.\n\nSummarise the information by selecting and reporting the main features, and make comparisons where relevant.",
    chart: {
      kind: "bar",
      title: "Monthly public library use by age group, 2010 and 2023",
      unit: "% of age group",
      categories: ["16–24", "25–44", "45–64", "65 and over"],
      series: [
        { name: "2010", values: [42, 55, 48, 38] },
        { name: "2023", values: [25, 40, 44, 47] },
      ],
    },
    guidance: [
      "Write at least 150 words. You have about 20 minutes for this task.",
      "Report the data: do not give opinions or explanations for the trends.",
      "Select the main features (the biggest change, the highest and lowest figures, the reversal) and support them with figures.",
      "Structure: introduction that paraphrases the prompt, an overview of the main trends, then body paragraphs of detail.",
    ],
  },
  {
    task: 2,
    minutes: 40,
    minWords: 250,
    prompt:
      "Some people believe that universities should only offer courses that lead directly to employment. Others argue that universities should also teach subjects for their own sake.\n\nDiscuss both views and give your own opinion.",
    guidance: [
      "Write at least 250 words. You have about 40 minutes for this task.",
      "Deal with both views, then state and support your own position. A one-sided answer caps Task Response.",
      "Use a clear position from the introduction and keep it consistent; examples should be specific, not invented statistics.",
      "Leave two minutes to check articles, plurals and verb forms: grammar range matters, but so does accuracy.",
    ],
  },
];

/** Plain-language summary of the four public IELTS Writing criteria, band by band. */
export const writingCriteria = [
  {
    key: "task",
    name: "Task achievement / response",
    bands: [
      { band: 8, text: "Covers every part of the task fully, with a clear position and well-developed, relevant ideas." },
      { band: 7, text: "Covers the task, presents a clear position throughout, and supports main ideas with relevant examples." },
      { band: 6, text: "Addresses all parts, though some parts are covered more fully than others; position is present but may be unclear at points." },
      { band: 5, text: "Answers the task only partly; format may be wrong (for example, no overview in Task 1); ideas are listed rather than developed." },
    ],
  },
  {
    key: "coherence",
    name: "Coherence and cohesion",
    bands: [
      { band: 8, text: "Sequences information logically, manages paragraphing well, and uses cohesion unobtrusively." },
      { band: 7, text: "Logically organised with clear progression; a range of linking devices used, with some slight over- or under-use." },
      { band: 6, text: "Coherent overall with clear paragraphs, but linking is sometimes mechanical and referencing is not always clear." },
      { band: 5, text: "Organisation is present but progression is unclear; paragraphs may be missing or used illogically." },
    ],
  },
  {
    key: "lexical",
    name: "Lexical resource",
    bands: [
      { band: 8, text: "Wide vocabulary used fluently and precisely; occasional slips in word choice or spelling do not impede meaning." },
      { band: 7, text: "Sufficient range to allow some flexibility; some less common vocabulary; a few errors in choice, spelling or collocation." },
      { band: 6, text: "Adequate range for the task; attempts less common words with inaccuracy; errors do not usually block meaning." },
      { band: 5, text: "Limited range, noticeable repetition, and errors that can cause difficulty for the reader." },
    ],
  },
  {
    key: "grammar",
    name: "Grammatical range and accuracy",
    bands: [
      { band: 8, text: "A wide range of structures used flexibly; most sentences are error-free; only occasional slips." },
      { band: 7, text: "Variety of complex structures; frequent error-free sentences; a few errors that do not impede communication." },
      { band: 6, text: "Mix of simple and complex forms; some errors in grammar and punctuation that rarely block meaning." },
      { band: 5, text: "Limited range of structures; errors are frequent and can cause the reader difficulty." },
    ],
  },
];

export const speakingSet: SpeakingSet = {
  part1: {
    topic: "Introduction and interview (4–5 minutes)",
    questions: [
      "Let's talk about where you live. Do you live in a house or an apartment?",
      "What do you like most about your neighbourhood?",
      "Is it a good place for students? Why?",
      "Now let's move on to studying. What subject are you studying at the moment?",
      "What is the most difficult part of it?",
      "Do you prefer studying in the morning or in the evening? Why?",
      "And what about free time? What do you usually do at the weekend?",
    ],
  },
  part2: {
    cue: "Describe a skill you learned that took a long time to become good at.\n\nYou should say:\n• what the skill is\n• how you learned it\n• how long it took\nand explain how you felt when you finally became good at it.",
    points: ["what the skill is", "how you learned it", "how long it took", "how you felt when you got good at it"],
    prepSeconds: 60,
    speakSeconds: 120,
  },
  part3: {
    topic: "Discussion (4–5 minutes)",
    questions: [
      "Why do you think some skills take much longer to learn than others?",
      "Is it better to learn a skill from a teacher or by yourself? Why?",
      "Some people say children should be taught practical skills at school. Do you agree?",
      "How has the internet changed the way people learn new skills?",
      "Do you think people give up too easily when learning something difficult?",
    ],
  },
};

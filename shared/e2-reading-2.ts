import type { ReadingPassage } from "./types";

const H = [
  "i. Why brightness is the wrong measure",
  "ii. Why brighter lights do not make safer streets",
  "iii. The effect of street lighting on insects and birds",
  "iv. Light, sleep and the colour of the spectrum",
  "v. A city that dimmed and measured the result",
  "vi. The practical conclusion: light where it is needed",
  "vii. The cost of lighting to a city budget",
  "viii. The history of a single street lamp",
];

export const e2Reading2: ReadingPassage[] = [
  {
    part: 2,
    title: "Turning down the lights",
    subtitle: "Cities are rethinking how much light they need at night, and discovering that the answer is complicated.",
    groups: [
      { id: "r2a", instruction: "The passage has six paragraphs, A–F. Choose the correct heading for paragraphs B–F from the list of headings. NB There are more headings than paragraphs.", from: 14, to: 18 },
      { id: "r2b", instruction: "Which paragraph contains the following information? Write the correct letter, A–F.", from: 19, to: 22 },
      { id: "r2c", instruction: "Complete the summary. Choose NO MORE THAN TWO WORDS from the passage for each answer.", from: 23, to: 26 },
    ],
    body: [
      "A. In 2018 the city of Tucson, Arizona, replaced 19,000 street lights with LEDs and then did something unusual: it turned them down. The new lamps were dimmed to about half their capacity, and the savings were measured, not estimated. The city cut its street-lighting bill by more than half, and, according to the police data that followed, night-time traffic collisions fell slightly. The result was not that darkness is safer. It was that the light had been far brighter than anyone needed.",
      "B. For most of the twentieth century, the answer to night-time crime was more light. The assumption was so widely shared that it was rarely tested. When it was tested, in a series of randomised trials in the 2000s, the results were awkward: improved street lighting was associated with a small reduction in crime in some studies, no measurable effect in others, and in two cases an increase, which the authors suggested might be because brighter streets are emptier streets. What the trials did show consistently was a reduction in the fear of crime, which is a different thing and matters to the people living there.",
      "C. The reason brightness is a poor measure is that the eye does not respond to it directly. What matters at night is contrast, and glare. A very bright lamp above a dark pavement makes the pavement harder to see, because the pupil contracts. The lighting engineer's term is disability glare, and it is the reason many people find modern LED streets less comfortable than the orange sodium lamps they replaced, even though the LEDs are brighter.",
      "D. Light also has a biology. Most of the insects that pollinate and that feed bats are nocturnal, and artificial light draws them out of the habitat where they work. A study of street lamps in southern England found that hedgerows lit at night produced fewer moth caterpillars, which is a food source for birds. The effect was measurable at the level of the whole street, not only under the lamp.",
      "E. For people, the evidence concerns sleep. Light entering the eye at night suppresses melatonin, and the effect is strongest in the blue part of the spectrum, which is exactly the part that white LEDs emit most of. Bedrooms facing a bright street have measurable later sleep onset in the studies that have looked, and the effect is larger for shift workers and adolescents. Several cities now require new street lighting to be shielded so that no light escapes above the horizontal.",
      "F. None of this means the answer is darkness. A street that is too dark excludes people, and the people it excludes first are those who cannot see well. The practical conclusion from the trials and the biology is narrower: light where it is needed, at the level needed, at the colour that does the least harm, and switched off or dimmed when nobody is there. That is a design problem, and it is cheaper than the alternative.",
    ],
    questions: [
      { id: "E2R14", number: 14, type: "match", prompt: "Paragraph B", options: H, answer: "ii", explanation: "Paragraph B tests the assumption that more light means less crime.", group: "r2a" },
      { id: "E2R15", number: 15, type: "match", prompt: "Paragraph C", options: H, answer: "i", explanation: "Paragraph C explains that brightness is the wrong measure: contrast and glare are what matter.", group: "r2a" },
      { id: "E2R16", number: 16, type: "match", prompt: "Paragraph D", options: H, answer: "iii", explanation: "Paragraph D is about insects, caterpillars and the birds that feed on them.", group: "r2a" },
      { id: "E2R17", number: 17, type: "match", prompt: "Paragraph E", options: H, answer: "iv", explanation: "Paragraph E covers sleep, melatonin and the blue part of the spectrum.", group: "r2a" },
      { id: "E2R18", number: 18, type: "match", prompt: "Paragraph F", options: H, answer: "vi", explanation: "Paragraph F gives the practical conclusion: light where it is needed, at the level needed, dimmed when nobody is there.", group: "r2a" },
      { id: "E2R19", number: 19, type: "match", prompt: "a figure for how much a city saved by dimming", options: ["A", "B", "C", "D", "E", "F"], answer: "A", explanation: "Paragraph A: the bill was cut by more than half.", group: "r2b" },
      { id: "E2R20", number: 20, type: "match", prompt: "the suggestion that bright streets may be empty streets", options: ["A", "B", "C", "D", "E", "F"], answer: "B", explanation: "Paragraph B raises this as a possible explanation for the two increases.", group: "r2b" },
      { id: "E2R21", number: 21, type: "match", prompt: "a requirement that light must not escape upwards", options: ["A", "B", "C", "D", "E", "F"], answer: "E", explanation: "Paragraph E: several cities require shielding so no light escapes above the horizontal.", group: "r2b" },
      { id: "E2R22", number: 22, type: "match", prompt: "a study of caterpillars under street lamps", options: ["A", "B", "C", "D", "E", "F"], answer: "D", explanation: "Paragraph D describes the southern England study.", group: "r2b" },
      { id: "E2R23", number: 23, type: "gap", prompt: "The eye responds to contrast and to ______, not to brightness directly.", answer: "glare", explanation: "Paragraph C: what matters at night is contrast and glare.", wordLimit: "NO MORE THAN TWO WORDS", group: "r2c" },
      { id: "E2R24", number: 24, type: "gap", prompt: "The trials showed a consistent reduction in the ______ of crime.", answer: "fear", explanation: "Paragraph B: a reduction in the fear of crime, which is different from crime itself.", wordLimit: "NO MORE THAN TWO WORDS", group: "r2c" },
      { id: "E2R25", number: 25, type: "gap", prompt: "Light at night suppresses ______, especially blue light.", answer: "melatonin", explanation: "Paragraph E: light suppresses melatonin, most strongly in the blue part of the spectrum.", wordLimit: "NO MORE THAN TWO WORDS", group: "r2c" },
      { id: "E2R26", number: 26, type: "gap", prompt: "A street that is too dark excludes people who cannot ______ well.", answer: "see", explanation: "Paragraph F: the people excluded first are those who cannot see well.", wordLimit: "NO MORE THAN TWO WORDS", group: "r2c" },
    ],
  },
];

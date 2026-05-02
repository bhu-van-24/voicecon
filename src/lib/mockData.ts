export const sessions = [
  {
    id: "1",
    title: "Workplace Discussion",
    description: "Navigate a project status update meeting with cross-functional stakeholders",
    duration: "2 min",
    status: "available" as const,
  },
  {
    id: "2",
    title: "Client Interaction",
    description: "Handle a client's concerns about project timelines and deliverables",
    duration: "5 min",
    status: "locked" as const,
  },
  {
    id: "3",
    title: "Team Meeting",
    description: "Lead a sprint retrospective with development and design teams",
    duration: "5 min",
    status: "locked" as const,
  },
  {
    id: "essay",
    title: "Essay Writing",
    description: "Write a 250-300 word essay on technical and abstract topics with AI evaluation",
    duration: "15 min",
    status: "available" as const,
  },
  {
    id: "jam",
    title: "Just a Minute",
    description: "Speak continuously for 1 minute on a topic with AI-powered feedback",
    duration: "2 min",
    status: "available" as const,
  },
];

export const mockScores = {
  accuracy: 7,
  clarity: 8,
  fluency: 6,
  pronunciation: 7,
  professionalTone: 8,
};

export const pastSessions = [
  { date: "Mar 20", overall: 72 },
  { date: "Mar 18", overall: 65 },
  { date: "Mar 15", overall: 58 },
  { date: "Mar 12", overall: 70 },
  { date: "Mar 10", overall: 63 },
];

export type SpeakerGender = "male" | "female";

export interface ConversationLine {
  speaker: string;
  gender: SpeakerGender;
  avatar: string; // initials
  text: string;
}

export const conversationLines: ConversationLine[] = [
  {
    speaker: "Manager",
    gender: "male",
    avatar: "M",
    text: "Good morning. Quick status check on the client dashboard. Priya, where are we?",
  },
  {
    speaker: "Priya",
    gender: "female",
    avatar: "P",
    text: "API integration is at 80 percent but we're blocked on the SSO handshake — the client's IT team needs to respond by Wednesday. As a fallback we have session tokens so the rest of the team stays unblocked. Data visualization is fully done.",
  },
  {
    speaker: "Manager",
    gender: "male",
    avatar: "M",
    text: "Good. Rohan, mobile update?",
  },
  {
    speaker: "Rohan",
    gender: "male",
    avatar: "R",
    text: "Almost done. The analytics table needs one more day for smaller screens. Ready tomorrow afternoon.",
  },
  {
    speaker: "Manager",
    gender: "male",
    avatar: "M",
    text: "Got it. I'll flag the SSO as a timeline risk when I update the client today. End of week delivery is still the target.",
  },
];

export const questions = [
  {
    id: "q1",
    type: "factual" as const,
    text: "What percentage of the API integration has been completed?",
    expectedAnswer: "The API integration is at about 80% complete.",
  },
  {
    id: "q2",
    type: "inference" as const,
    text: "Based on the conversation, what is the biggest risk to the project timeline?",
    expectedAnswer: "The biggest risk is the dependency on the client's IT team for the SSO authentication handshake.",
  },
  {
    id: "q3",
    type: "situational" as const,
    text: "If you were the Project Manager and the client's IT team didn't respond by Wednesday, what would you do?",
    expectedAnswer: "I would escalate through the client's project sponsor and explore alternative authentication approaches as a fallback.",
  },
];

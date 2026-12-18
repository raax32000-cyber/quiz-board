import { defineEveryApp } from "@every-app/sdk";

export default defineEveryApp({
  id: "quiz-board",
  name: "Quiz Board",
  icon: "/icon.svg",
  description:
    "Build question categories and host team quiz games on a points board with a timer, lifelines and scores.",
  resources: {
    d1: ["DB"],
  },
});

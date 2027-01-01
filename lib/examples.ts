import examples from "@/data/examples.json";
import type { ExampleCase } from "./types";

export function listExamples(): ExampleCase[] {
  return examples as ExampleCase[];
}

export function getExample(id: string): ExampleCase | undefined {
  return listExamples().find((example) => example.id === id);
}

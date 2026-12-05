import * as mockProvider from "./mockProvider.js";
import * as claudeProvider from "./claudeProvider.js";

// The AI behind the application reviews. Chosen by AI_PROVIDER in the
// server's environment: "claude" (or "anthropic") asks Claude, with the
// applicant's name and contact details taken out (claudeProvider.js, needs
// ANTHROPIC_API_KEY); "mock" (the default) makes clearly marked sample text
// from the inputs and calls no AI service.
//
// A provider module exports:
//   name                     e.g. "mock"
//   review({ kind, fields, inputs }) -> { model, output, usage? }
// where `usage` (optional) is the usage object of the AI's response
// (input_tokens, output_tokens, cache_read_input_tokens,
// cache_creation_input_tokens), counted on the App Settings usage card
// (aiUsage/). A provider that calls no AI service leaves it out.
// where `fields` are AI_REVIEW_FIELDS entries ({ key, label, type, options?,
// min?, max? }) the output must contain exactly, and `inputs` is:
//   { application: { form answers, current AI values, ... },
//     transcripts: [{ source: "text", text, createdAt } |
//                   { source: "file", name, extension, readBytes() }] }
// The caller checks the output (reviews.js), whatever the provider.
// A provider may also export `ready()` (false when something it needs, such as
// its API key, is missing) and `model` (named in a failure record).
// A provider's error with `public: true` and a `status` is shown to the user as it
// is (e.g. the daily limit); any other error is hidden behind a general message.
// Adding a provider: a module with the same exports, one entry below,
// and its API key in the environment.

const PROVIDERS = {
  mock: mockProvider,
  claude: claudeProvider,
  anthropic: claudeProvider,
};

export function aiProvider() {
  const name = (process.env.AI_PROVIDER || "mock").trim().toLowerCase();

  return PROVIDERS[name] ?? null;
}

export function aiProviderName() {
  return (process.env.AI_PROVIDER || "mock").trim().toLowerCase();
}

export const scan = {
  wrongDocument: (document: string) => `This looks like ${document}.`,
  notPrescription: "This does not look like a prescription.",
  mixedDocument: "This photo has more than one document.",
  notSureEnough: "We could not tell if this is a prescription.",
  notSureBanner: "We are not fully sure this is a prescription. Please check the result.",
  firstPageOnly: "Only the first page of this PDF is read.",
  partialRead: "We could only read part of this prescription. Please check every line.",
  noMedicines: "No medicines were found.",
  readFailed: "We could not read this prescription. Please try again.",
} as const;

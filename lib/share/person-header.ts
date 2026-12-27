// How the phone says who family audio is for. In a header, because servers log
// addresses and a name must not be in a log (P4). JSON, so that nobody, "", is
// not an empty header.
export const PERSON_HEADER = "x-prescription-person";

export const encodePerson = (person: string): string => encodeURIComponent(JSON.stringify(person));

/** Throws on what encodePerson did not make. */
export const decodePerson = (sent: string): unknown => JSON.parse(decodeURIComponent(sent));

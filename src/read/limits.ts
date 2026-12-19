/**
 * Limits on what the page reads. A file is untrusted, so every text has a longest length and
 * every list a largest size. Text over its limit is cut. An ID over its limit makes the file bad,
 * since a cut ID could match another ID.
 */

export const MAX_FILES = 1000;
export const MAX_FILE_BYTES = 100 * 1024 * 1024;
export const MAX_FILE_NAME = 200;

/** The most entries in one list, e.g., the segments of a snapshot. */
export const MAX_ENTRIES = 50_000;

export const MAX_ID = 512;
export const MAX_NAME = 300;
export const MAX_DESCRIPTION = 2000;
export const MAX_OWNER = 200;
export const MAX_TAG = 100;
export const MAX_TAGS = 50;
export const MAX_GRADE = 8;
export const MAX_LABEL = 120;

/** The longest time zone name, e.g., "W. Europe Standard Time". */
export const MAX_ZONE = 64;

export type Mark = "correct" | "partial" | "incorrect";

function clean(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ").replace(/[.!?]+$/g, "");
}

function strip(value: string) {
  return value.normalize("NFD").replace(/\p{M}/gu, "");
}

function distance(left: string, right: string) {
  if (Math.abs(left.length - right.length) > 1 || left.length > 200 || right.length > 200) {
    return 2;
  }

  const rows = Array.from({ length: left.length + 1 }, (_, index) => [index]);
  for (let column = 1; column <= right.length; column += 1) {
    rows[0][column] = column;
  }

  for (let row = 1; row <= left.length; row += 1) {
    for (let column = 1; column <= right.length; column += 1) {
      const swap = left[row - 1] === right[column - 1] ? 0 : 1;
      rows[row][column] = Math.min(
        rows[row - 1][column] + 1,
        rows[row][column - 1] + 1,
        rows[row - 1][column - 1] + swap,
      );
    }
  }

  return rows[left.length][right.length];
}

export function markAnswer(input: string, expected: string): Mark {
  const given = clean(input);
  const answer = clean(expected);

  if (!given || !answer) {
    return "incorrect";
  }

  if (given === answer) {
    return "correct";
  }

  const looseGiven = strip(given);
  const looseAnswer = strip(answer);

  if (looseGiven === looseAnswer || distance(looseGiven, looseAnswer) === 1) {
    return "partial";
  }

  return "incorrect";
}

export function gradeForMark(mark: Mark): "again" | "hard" | "good" {
  if (mark === "correct") {
    return "good";
  }

  if (mark === "partial") {
    return "hard";
  }

  return "again";
}

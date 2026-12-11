// The topic shown instead of "Day NN" on /labs (docs/architecture/labs-level-tables.md section 7). The day is the course
// lesson number in the lab titles; the topic is the name of the folder in the owner's learn-python-step-by-step repo that the
// day's questions came from, so the two numbers differ for some days (day 11 is String, day 12 is Loop-Pattern).
export const DAY_TOPICS: Readonly<Record<string, Readonly<Record<number, string>>>> = {
  "python-beginners-python-practice": {
    1: "Introduction and print function",
    2: "Operators",
    3: "Built-in Functions",
    4: "Conditional Statements",
    5: "Conditional Statements: Hands On",
    6: "While Loop",
    7: "Jump Statements",
    9: "For Loop",
    10: "For Loop: Hands On",
    11: "String",
    12: "Loop Patterns",
    13: "String: Hands On",
    14: "List Data Type",
    16: "Tuple and Set",
    17: "Dictionary",
    18: "File Handling",
    19: "File Handling: Part 2",
    20: "Exception Handling",
    21: "Functions",
    22: "Functions: Part 2",
    24: "OOPs: Class",
    25: "OOPs: Constructor and Method Overriding",
    26: "OOPs: Inheritance",
    27: "OOPs: Access Specifier",
  },
};

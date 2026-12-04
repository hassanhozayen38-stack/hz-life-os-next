package io.github.hassanhozayen38_stack.hzlifeos;

enum WidgetDesign {
    TASKS_LIST("tasks"), TASKS_NEXT("tasks"), TASKS_PLAN("tasks"),
    HABITS_CARDS("habits"), HABITS_SINGLE("habits"), HABITS_WEEK("habits"),
    BOOKS_LAST("library"), BOOKS_SHELF("library"), BOOKS_PAGE("library"),
    FOCUS_RING("focus"), FOCUS_CONTROLS("focus"), FOCUS_ROUNDS("focus"),
    REVIEW_QUESTION("knowledge"), REVIEW_LIST("knowledge"), REVIEW_QUICK("knowledge"),
    FINANCE_BALANCE("finances"), FINANCE_ADD("finances"), FINANCE_WALLETS("finances"),
    PEOPLE_LIST("relationships"), PEOPLE_SINGLE("relationships"), PEOPLE_GROUPS("relationships"),
    JOURNAL_TODAY("journal"), JOURNAL_PROMPT("journal"), JOURNAL_WEEK("journal");

    final String key;

    WidgetDesign(String key) { this.key = key; }

    boolean showsRows() {
        return this == TASKS_LIST || this == TASKS_PLAN || this == HABITS_CARDS
            || this == REVIEW_LIST || this == PEOPLE_LIST || this == PEOPLE_GROUPS;
    }

    boolean browsable() {
        return this == HABITS_SINGLE || this == HABITS_WEEK || this == PEOPLE_SINGLE;
    }
}

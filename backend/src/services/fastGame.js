function reject(message) {
    const error = new Error(message);
    error.status = 409;
    throw error;
}

function getFastRound(template) {
    const round = template.rounds.find(
        (item) => item.type === "fast_answer"
    );

    if (!round) reject("This template has no Fast Answer round.");

    return round;
}

// Expiration is derived from the server deadline.
// Reading or refreshing the game does not restart the timer.
export function settleFastClock(current, now = Date.now()) {
    if (!current) return null;

    const state = structuredClone(current);

    if (
        state.phase === "fast" &&
        state.fast.stage === "running" &&
        now >= state.fast.deadline
    ) {
        state.fast.stage =
            state.fast.turn === 0 ? "between" : "review";

        state.fast.deadline = null;
    }

    return state;
}

export function applyFastAction(template, current, action) {
    const state = settleFastClock(current);
    const round = getFastRound(template);
    const questions = round.questions;

    if (action.type === "FAST_SETUP") {
        if (state.phase !== "fast_ready") {
            reject("Complete the regular rounds first.");
        }

        if (
            ![0, 1].includes(action.teamId) ||
            !Array.isArray(action.playerNames) ||
            action.playerNames.length !== 2 ||
            action.playerNames.some(
                (name) =>
                    typeof name !== "string" ||
                    !name.trim() ||
                    name.trim().length > 50
            )
        ) {
            reject("Select a team and enter two player names.");
        }

        state.phase = "fast";
        state.fast = {
            teamId: action.teamId,
            playerNames: action.playerNames.map((name) => name.trim()),
            stage: "ready",
            turn: 0,
            questionIndex: 0,
            deadline: null,

            questionStates: [0, 1].map(() =>
                questions.map(() => "pending")
            ),

            results: [0, 1].map(() =>
                questions.map(() => ({
                    text: "",
                    correct: false,
                    revealed: false,
                }))
            ),
        };

        return state;
    }

    if (state.phase !== "fast") {
        reject("Set up Fast Answer first.");
    }

    const fast = state.fast;
    // Support sessions created before question tracking was added.
    fast.questionStates ??= [0, 1].map(() =>
        questions.map(() => "pending")
    );

    if (["FAST_PASS", "FAST_ANSWERED"].includes(action.type)) {
        if (fast.stage !== "running") {
            reject("Questions can only be answered or passed while time remains.");
        }

        const currentIndex = fast.questionIndex;
        const statuses = fast.questionStates[fast.turn];

        statuses[currentIndex] =
            action.type === "FAST_PASS" ? "passed" : "answered";

        // Search forward, wrapping around the question list.
        const otherIndexes = Array.from(
            { length: questions.length - 1 },
            (_, offset) => (currentIndex + offset + 1) % questions.length
        );

        // Unseen questions come first, then previously passed questions.
        const nextPending = otherIndexes.find(
            (index) => statuses[index] === "pending"
        );

        const nextPassed = otherIndexes.find(
            (index) => statuses[index] === "passed"
        );

        fast.questionIndex =
            nextPending ?? nextPassed ?? currentIndex;

        return state;
    }

    if (action.type === "FAST_START") {
        if (!["ready", "between"].includes(fast.stage)) {
            reject("A player cannot start in this phase.");
        }

        if (fast.stage === "between") {
            fast.turn = 1;
        }

        fast.questionIndex = 0;
        fast.deadline = Date.now() + round.timerSeconds * 1000;
        fast.stage = "running";

        return state;
    }

    if (action.type === "FAST_QUESTION") {
        if (
            fast.stage !== "running" ||
            !Number.isInteger(action.questionIndex) ||
            action.questionIndex < 0 ||
            action.questionIndex >= questions.length
        ) {
            reject("Question navigation is unavailable.");
        }

        fast.questionIndex = action.questionIndex;
        return state;
    }

    if (action.type === "FAST_FINISH") {
        if (fast.stage !== "running") {
            reject("This player's turn has already ended.");
        }

        fast.stage = fast.turn === 0 ? "between" : "review";
        fast.deadline = null;

        return state;
    }

    if (action.type === "FAST_SAVE_REVIEW") {
        if (fast.stage !== "review") {
            reject("Responses can only be edited during review.");
        }

        if (
            !Array.isArray(action.results) ||
            action.results.length !== 2 ||
            action.results.some(
                (responses) =>
                    !Array.isArray(responses) ||
                    responses.length !== questions.length
            )
        ) {
            reject("Provide a response entry for every question and player.");
        }

        fast.results = action.results.map((responses) =>
            responses.map((response) => {
                if (
                    !response ||
                    typeof response.text !== "string" ||
                    response.text.trim().length > 200 ||
                    typeof response.correct !== "boolean"
                ) {
                    reject("Each response needs valid text and a correctness value.");
                }

                if (response.correct && !response.text.trim()) {
                    reject("Enter the spoken answer before marking it correct.");
                }

                return {
                    text: response.text.trim(),
                    correct: response.correct,
                    revealed: false,
                };
            })
        );

        if (action.openResults === true) {
            fast.stage = "results";
        }

        return state;
    }

    if (action.type === "FAST_REVEAL") {
        if (
            fast.stage !== "results" ||
            ![0, 1].includes(action.playerIndex) ||
            !Number.isInteger(action.questionIndex) ||
            action.questionIndex < 0 ||
            action.questionIndex >= questions.length
        ) {
            reject("Invalid result reveal.");
        }

        const response =
            fast.results[action.playerIndex][action.questionIndex];

        if (response.revealed) {
            reject("This response is already revealed.");
        }

        response.revealed = true;
        return state;
    }

    if (action.type === "FAST_FINALIZE") {
        if (
            fast.stage !== "results" ||
            fast.results.some((responses) =>
                responses.some((response) => !response.revealed)
            )
        ) {
            reject("Reveal all responses before awarding points.");
        }

        const bonus = fast.results.reduce(
            (total, responses) =>
                total +
                responses.reduce(
                    (sum, response, index) =>
                        sum +
                        (response.correct ? questions[index].answers[0].points : 0),
                    0
                ),
            0
        );

        const team = state.teams.find(
            (item) => item.id === fast.teamId
        );

        if (
            !Number.isSafeInteger(bonus) ||
            !Number.isSafeInteger(team.score + bonus)
        ) {
            reject("Score exceeds the supported numeric range.");
        }

        team.score += bonus;
        fast.awardedPoints = bonus;
        fast.stage = "done";

        return state;
    }

    reject("Unknown Fast Answer action.");
}

// Public projection: no expected answers or hidden player responses.
export function fastAudienceBoard(template, current) {
    const state = settleFastClock(current);
    const fast = state.fast;
    const round = getFastRound(template);

    const showResults = ["results", "done"].includes(fast.stage);

    return {
        phase: "fast",
        teams: state.teams,

        fast: {
            stage: fast.stage,
            teamName: state.teams[fast.teamId].name,
            playerNames: fast.playerNames,
            turn: fast.turn,
            deadline: fast.deadline,
            duration: round.timerSeconds,
            awardedPoints: fast.awardedPoints ?? null,

            playerTotals: fast.results.map((responses) =>
                responses.reduce(
                    (total, response, index) =>
                        total +
                        (response.revealed && response.correct
                            ? round.questions[index].answers[0].points
                            : 0),
                    0
                )
            ),

            rows: showResults
                ? round.questions.map((question, questionIndex) => {
                    const responses = fast.results.map(
                        (items) => items[questionIndex]
                    );

                    return {
                        position: questionIndex + 1,

                        question: responses.some((item) => item.revealed)
                            ? question.text
                            : null,

                        responses: responses.map((response) =>
                            response.revealed
                                ? {
                                    text: response.text,
                                    correct: response.correct,
                                    points: response.correct
                                        ? question.answers[0].points
                                        : 0,
                                }
                                : null
                        ),
                    };
                })
                : [],
        },
    };
}
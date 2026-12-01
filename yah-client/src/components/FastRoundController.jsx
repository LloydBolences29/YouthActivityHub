import { useEffect, useState } from "react";
import GameCountdown from "./GameCountdown";

export default function FastRoundController({
    game,
    template,
    busy,
    onAction,
}) {
    const state = game.state;

    const round = template.rounds.find(
        (item) => item.type === "fast_answer"
    );

    const questions = round.questions;
    const fast = state.fast;

    const [teamId, setTeamId] = useState(state.teams[0].id);
    const [names, setNames] = useState(["Player 1", "Player 2"]);
    const [review, setReview] = useState(null);

    useEffect(() => {
        if (fast?.stage === "review") {
            setReview(
                fast.results.map((responses) =>
                    responses.map((response) => ({
                        text: response.text,
                        correct: response.correct,
                    }))
                )
            );
        }
    }, [fast?.stage, fast?.results]);

    function updateResponse(playerIndex, questionIndex, field, value) {
        setReview((current) =>
            current.map((responses, index) =>
                index === playerIndex
                    ? responses.map((response, responseIndex) =>
                        responseIndex === questionIndex
                            ? { ...response, [field]: value }
                            : response
                    )
                    : responses
            )
        );
    }

    if (state.phase === "fast_ready") {
        return (
            <form
                onSubmit={(event) => {
                    event.preventDefault();

                    onAction({
                        type: "FAST_SETUP",
                        teamId: Number(teamId),
                        playerNames: names,
                    });
                }}
            >
                <h3>Set up Fast Answer</h3>

                <p className="text-muted">
                    {questions.length} questions · {round.timerSeconds} seconds
                    per player
                </p>

                <fieldset disabled={busy}>
                    <label>
                        Team receiving the Fast Answer points
                        <select
                            value={teamId}
                            onChange={(event) => setTeamId(event.target.value)}
                        >
                            {state.teams.map((team) => (
                                <option key={team.id} value={team.id}>
                                    {team.name}
                                </option>
                            ))}
                        </select>
                    </label>

                    {names.map((name, index) => (
                        <label key={index}>
                            Player {index + 1}
                            <input
                                required
                                maxLength={50}
                                value={name}
                                onChange={(event) =>
                                    setNames((current) =>
                                        current.map((value, playerIndex) =>
                                            playerIndex === index
                                                ? event.target.value
                                                : value
                                        )
                                    )
                                }
                            />
                        </label>
                    ))}

                    <button type="submit">Prepare Fast Answer</button>
                </fieldset>
            </form>
        );
    }

    if (fast.stage === "ready" || fast.stage === "between") {
        const playerIndex = fast.stage === "ready" ? 0 : 1;

        return (
            <section>
                <h3>
                    {fast.stage === "ready"
                        ? "Player 1 is next"
                        : "Time to switch players"}
                </h3>

                <p>
                    Next player: <strong>{fast.playerNames[playerIndex]}</strong>
                </p>

                <p className="text-muted">
                    {playerIndex === 0
                        ? "Make sure Player 2 cannot hear the questions. Ask your assistant to record Player 1's responses."
                        : "Bring Player 2 in. Keep Player 1's responses private. Ask your assistant to record Player 2's responses."}
                </p>

                <button
                    type="button"
                    disabled={busy}
                    onClick={() => onAction({ type: "FAST_START" })}
                >
                    Start {fast.playerNames[playerIndex]} — {round.timerSeconds}s
                </button>
            </section>
        );
    }

    if (fast.stage === "running") {
        const question = questions[fast.questionIndex];

        const questionStates =
            fast.questionStates?.[fast.turn] ??
            questions.map(() => "pending");

        const passedIndexes = questionStates
            .map((status, index) => (status === "passed" ? index : null))
            .filter((index) => index !== null);

        const allAnswered = questionStates.every(
            (status) => status === "answered"
        );

        return (
            <section>
                <h3>{fast.playerNames[fast.turn]}'s turn</h3>

                <GameCountdown
                    deadline={fast.deadline}
                    serverNow={game.serverNow}
                />

                <p className="text-muted">
                    Question {fast.questionIndex + 1} of {questions.length}
                </p>

                <h3 className="fast-private-question">{question.text}</h3>

                <p>
                    Expected answer:{" "}
                    <strong>{question.answers[0].text}</strong>
                </p>

                <div className="game-action-row">
                    <button
                        type="button"
                        disabled={
                            busy ||
                            questionStates[fast.questionIndex] === "answered"
                        }
                        onClick={() => onAction({ type: "FAST_ANSWERED" })}
                    >
                        Answered / Next
                    </button>

                    <button
                        type="button"
                        className="btn-secondary"
                        disabled={busy}
                        onClick={() => onAction({ type: "FAST_PASS" })}
                    >
                        Pass
                    </button>
                </div>

                {passedIndexes.length > 0 && (
                    <div className="fast-passed-questions">
                        <h4>Return to passed questions</h4>

                        <div className="fast-question-buttons">
                            {passedIndexes.map((index) => (
                                <button
                                    type="button"
                                    key={questions[index].id}
                                    className="btn-secondary"
                                    disabled={busy || index === fast.questionIndex}
                                    onClick={() =>
                                        onAction({
                                            type: "FAST_QUESTION",
                                            questionIndex: index,
                                        })
                                    }
                                >
                                    Question {index + 1}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {allAnswered && (
                    <p role="status" className="text-muted">
                        All questions have been answered. You can end this turn early
                        or wait for the timer.
                    </p>
                )}
                <button
                    type="button"
                    className="btn-secondary"
                    disabled={busy}
                    onClick={() => {
                        if (window.confirm("End this player's turn early?")) {
                            onAction({ type: "FAST_FINISH" });
                        }
                    }}
                >
                    End turn early
                </button>
            </section>
        );
    }

    if (fast.stage === "review") {
        if (!review) return <p>Preparing response entry…</p>;

        return (
            <form
                onSubmit={(event) => {
                    event.preventDefault();

                    onAction({
                        type: "FAST_SAVE_REVIEW",
                        results: review,
                        openResults: true,
                    });
                }}
            >
                <h3>Review both players’ responses</h3>

                <p className="text-muted">
                    Enter the assistant's notes. Leave unanswered questions blank.
                    Mark correctness yourself.
                </p>

                <fieldset disabled={busy}>
                    {questions.map((question, questionIndex) => (
                        <section className="fast-review-card" key={question.id}>
                            <h4>Question {questionIndex + 1}</h4>
                            <p>{question.text}</p>

                            <p className="text-muted">
                                Expected: {question.answers[0].text}
                                {" · "}
                                {question.answers[0].points} points
                            </p>

                            {fast.playerNames.map((name, playerIndex) => (
                                <div className="fast-player-entry" key={playerIndex}>
                                    <label>
                                        {name}'s response
                                        <input
                                            maxLength={200}
                                            placeholder="Pass / no answer"
                                            value={review[playerIndex][questionIndex].text}
                                            onChange={(event) =>
                                                updateResponse(
                                                    playerIndex,
                                                    questionIndex,
                                                    "text",
                                                    event.target.value
                                                )
                                            }
                                        />
                                    </label>

                                    <label className="fast-correct-label">
                                        <input
                                            type="checkbox"
                                            checked={
                                                review[playerIndex][questionIndex].correct
                                            }
                                            onChange={(event) =>
                                                updateResponse(
                                                    playerIndex,
                                                    questionIndex,
                                                    "correct",
                                                    event.target.checked
                                                )
                                            }
                                        />
                                        Correct answer
                                    </label>
                                </div>
                            ))}
                        </section>
                    ))}

                    <button
                        type="button"
                        className="btn-secondary"
                        onClick={() =>
                            onAction({
                                type: "FAST_SAVE_REVIEW",
                                results: review,
                                openResults: false,
                            })
                        }
                    >
                        Save entries
                    </button>

                    <button type="submit">
                        Confirm entries and prepare reveals
                    </button>
                </fieldset>
            </form>
        );
    }

    if (fast.stage === "results") {
        const allRevealed = fast.results.every((responses) =>
            responses.every((response) => response.revealed)
        );

        return (
            <section>
                <h3>Reveal the results</h3>

                {questions.map((question, questionIndex) => (
                    <section className="fast-review-card" key={question.id}>
                        <p>
                            <strong>{questionIndex + 1}.</strong> {question.text}
                        </p>

                        {fast.playerNames.map((name, playerIndex) => {
                            const response =
                                fast.results[playerIndex][questionIndex];

                            const points = response.correct
                                ? question.answers[0].points
                                : 0;

                            return (
                                <button
                                    type="button"
                                    key={playerIndex}
                                    disabled={busy || response.revealed}
                                    onClick={() =>
                                        onAction({
                                            type: "FAST_REVEAL",
                                            playerIndex,
                                            questionIndex,
                                        })
                                    }
                                >
                                    {response.revealed ? "Revealed" : "Reveal"}: {name}
                                    {" — "}
                                    {response.text || "Pass / no answer"}
                                    {" — "}
                                    {points} points
                                </button>
                            );
                        })}
                    </section>
                ))}

                <button
                    type="button"
                    disabled={busy || !allRevealed}
                    onClick={() => onAction({ type: "FAST_FINALIZE" })}
                >
                    Award Fast Answer points to{" "}
                    {state.teams[fast.teamId].name}
                </button>
            </section>
        );
    }

    return (
        <section>
            <h3>Fast Answer complete!</h3>

            <p>
                <strong>{fast.awardedPoints} points</strong> added to{" "}
                {state.teams[fast.teamId].name}.
            </p>

            <p className="text-muted">
                Final team scores are shown above.
            </p>
        </section>
    );
}
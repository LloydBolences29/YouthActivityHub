import GameCountdown from "./GameCountdown";

export default function FastAudienceBoard({ board, serverNow }) {
  const fast = board.fast;

  return (
    <section className="fast-audience">
      <div className="game-scoreboard">
        {board.teams.map((team) => (
          <div key={team.id}>
            <span>{team.name}</span>
            <strong>{team.score}</strong>
          </div>
        ))}
      </div>

      <h2>Fast Answer</h2>
      <p>{fast.teamName}</p>

      {fast.stage === "ready" && (
        <>
          <h3>{fast.playerNames[0]} is getting ready</h3>
          <p>{fast.duration} seconds. Think fast!</p>
        </>
      )}

      {fast.stage === "running" && (
        <>
          <h3>{fast.playerNames[fast.turn]}'s turn</h3>

          <GameCountdown
            deadline={fast.deadline}
            serverNow={serverNow}
          />

          <p>Listen to your facilitator.</p>
        </>
      )}

      {fast.stage === "between" && (
        <>
          <h3>First turn complete!</h3>
          <p>Getting ready for {fast.playerNames[1]}.</p>
        </>
      )}

      {fast.stage === "review" && (
        <>
          <h3>Both turns complete!</h3>
          <p>Your facilitator is reviewing the responses.</p>
        </>
      )}

      {["results", "done"].includes(fast.stage) && (
        <>
          <div className="game-scoreboard">
            {fast.playerNames.map((name, index) => (
              <div key={index}>
                <span>{name}</span>
                <strong>{fast.playerTotals[index]}</strong>
              </div>
            ))}
          </div>

          {fast.rows.map((row) => (
            <section className="fast-result-row" key={row.position}>
              <h3>
                {row.question || `Question ${row.position}`}
              </h3>

              <div className="fast-result-players">
                {row.responses.map((response, playerIndex) => (
                  <div
                    className="fast-result-answer"
                    key={playerIndex}
                  >
                    <small>{fast.playerNames[playerIndex]}</small>

                    {response ? (
                      <>
                        <strong>
                          {response.text || "Pass / no answer"}
                        </strong>
                        <span>{response.points} points</span>
                      </>
                    ) : (
                      <strong>?</strong>
                    )}
                  </div>
                ))}
              </div>
            </section>
          ))}

          {fast.stage === "done" && (
            <>
              <h3>Fast Answer complete!</h3>
              <p>
                {fast.awardedPoints} points awarded to {fast.teamName}.
              </p>
            </>
          )}
        </>
      )}
    </section>
  );
}
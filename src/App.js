// Fully updated App.js with animations, updatePlayers support, centered UI, and event fixes
import React, { useEffect, useState } from "react";
import { io } from "socket.io-client";
import "bootstrap/dist/css/bootstrap.min.css";
import "./styles.css";
import "animate.css";

// Socket.io kliens inicializálása
const socket = io("http://localhost:3001", {
    withCredentials: true,
    transports: ['websocket', 'polling'],
    autoConnect: true,
    reconnection: true,
    reconnectionAttempts: 5
});

// Debug logok hozzáadása
socket.on("connect", () => {
    console.log("Connected to server");
});

socket.on("connect_error", (error) => {
    console.error("Connection error:", error);
});

const emptyGrid = () => Array(6).fill(null).map(() => Array(5).fill(""));
const emptyColors = () => Array(6).fill(null).map(() => Array(5).fill(""));

const App = () => {
  const [lobbyId, setLobbyId] = useState("");
  const [username, setUsername] = useState("");
  const [joined, setJoined] = useState(false);
  const [players, setPlayers] = useState({});
  const [isHost, setIsHost] = useState(false);
  const [gameState, setGameState] = useState(null);
  const [grid, setGrid] = useState(emptyGrid());
  const [colors, setColors] = useState(emptyColors());
  const [currentRow, setCurrentRow] = useState(0);
  const [inputIndex, setInputIndex] = useState(0);
  const [finalResults, setFinalResults] = useState(null);
  const [animateResult, setAnimateResult] = useState(false);
  const [gameSettings, setGameSettings] = useState({
    roundTime: 30,
    numberOfRounds: 5
  });
  const [error, setError] = useState(null);

  // Host átadás kezelése
  const handleHostTransfer = (newHostId) => {
    emit("transferHost", { toPlayerId: newHostId });
  };

  useEffect(() => {
    const handlers = {
      lobbyCreated: (data) => {
        console.log("Lobby created:", data); // Debug log
        setLobbyId(data.lobbyId);
        setJoined(true);
        setIsHost(true);
        setPlayers(data.players || {});
        setGameState({ status: "waiting" }); // Ez hiányzott!
      },
      joinedLobby: (data) => {
        setLobbyId(data.lobbyId);
        setPlayers(data.players || {});
        setJoined(true);
      },
      playerJoined: (data) => {
        setPlayers(data.players || {});
      },
      playerLeft: (data) => {
        console.log("Player left:", data);
        setPlayers(data.players || {});
      },
      lobbyClosed: () => {
        // Minden állapot resetelése, beleértve az isHost-ot is
        setJoined(false);
        setLobbyId("");
        setPlayers({});
        setGameState(null);
        setGrid(emptyGrid());
        setColors(emptyColors());
        setCurrentRow(0);
        setInputIndex(0);
        setFinalResults(null);
        setIsHost(false);  // Ezt mindenképp nullázzuk
        setGameSettings({  // Visszaállítjuk az alapértelmezett beállításokat
            roundTime: 30,
            numberOfRounds: 5
        });
      },
      updatePlayers: (data) => setPlayers(data.players || {}),
      hostChanged: ({ newHostId, players }) => {
        console.log("Host changed received:", {
            newHostId,
            mySocketId: socket.id,
            players,
            currentGameState: gameState?.status
        });
        
        // Csak a host státuszt és a játékoslistát frissítjük
        setIsHost(socket.id === newHostId);
        setPlayers(players);
      },
      gameStarted: (data) => {
        setGameState({
          status: "roundStarted",
          currentRound: 1,
          totalRounds: data.numberOfRounds, // Ez fontos a körök számához
          timeLeft: data.timeLeft
        });
        setGrid(emptyGrid());
        setColors(emptyColors());
        setCurrentRow(0);
        setInputIndex(0);
      },
      roundStarted: (data) => {
        setGameState(prev => ({
          ...prev,
          status: "roundStarted",
          currentRound: data.currentRound,
          timeLeft: data.timeLeft
        }));
        // Új kör kezdetekor töröljük a grid-et
        setGrid(emptyGrid());
        setColors(emptyColors());
        setCurrentRow(0);
        setInputIndex(0);
      },
      roundEnded: (data) => {
        setGameState(prev => ({
            ...prev,
            status: "showingWord",
            previousWord: data.word
        }));

        // 5 másodperc után vagy új kör kezdődik, vagy vége a játéknak
        setTimeout(() => {
            setGameState(prev => {
                if (!prev) return prev;
                
                if (prev.currentRound >= prev.totalRounds) {
                    // Ha ez volt az utolsó kör, akkor hagyjuk a szó megjelenítését
                    // A gameEnded esemény fogja kezelni a továbbiakat
                    return prev;
                }
                
                // Ha nem az utolsó kör volt, indulhat a következő
                return {
                    ...prev,
                    status: "roundStarted"
                };
            });
        }, 5000);
      },
      roundResults: ({ result }) => {
        setPlayers(result);
        setAnimateResult(true);
        setTimeout(() => setAnimateResult(false), 1000);
      },
      gameEnded: ({ result }) => {
        // Először beállítjuk a végeredményt és az állapotot
        setFinalResults(result);
        setGameState(prev => ({
            ...prev,
            status: "gameEnded"
        }));

        // 15 másodperc múlva visszadobjuk a várakozó képernyőre
        setTimeout(() => {
            setGameState({
                status: "waiting"
            });
            setGrid(emptyGrid());
            setColors(emptyColors());
            setCurrentRow(0);
            setInputIndex(0);
            setFinalResults(null);
        }, 15000);
      },

      guessResult: ({ result }) => {
  setCurrentRow(prevRow => {
    setColors(prevColors => {
      const updated = [...prevColors];
      updated[prevRow] = result.map(r => r.status);
      return updated;
    });
    return prevRow + 1;
  });

  setInputIndex(0);
},


      leftLobby: () => {
        // A socket.id === socket.id mindig igaz, helyette ellenőrizzük, hogy tényleg mi léptünk-e ki
        // Nem csinálunk semmit, mivel az emit függvény már kezeli a kilépést
      },
      updateGameState: (state) => {
        setGameState(prev => ({
          ...prev,
          ...state,
          timeLeft: state.timeLeft
        }));
      },
      error: (message) => {
        console.error("Server error:", message); // Debug log
      }
    };

    Object.entries(handlers).forEach(([event, fn]) => socket.on(event, fn));
    return () => Object.keys(handlers).forEach(event => socket.off(event));
  }, []);

  useEffect(() => {
    const keyHandler = (e) => {
      if (!joined || gameState?.status !== "roundStarted") return;
      
      if (e.key === "Backspace") {
        e.preventDefault();
        handleBackspace();
      } else if (e.key === "Enter") {
        e.preventDefault();
        submitGuess();
      } else {
        const char = e.key.toUpperCase();
        if (/^[A-Z]$/i.test(char)) {
          e.preventDefault();
          handleInput(char);
        }
      }
    };

    window.addEventListener("keydown", keyHandler);
    return () => window.removeEventListener("keydown", keyHandler);
  }, [joined, gameState?.status, inputIndex, currentRow, grid]);

  // Módosítsuk az emit függvényt
  const emit = (event, payload = {}) => {
    socket.emit(event, payload);
    // Csak akkor állítsuk vissza az állapotot, ha mi magunk léptünk ki
    // És ellenőrizzük, hogy a leaveLobby eseményről van-e szó
    if (event === "leaveLobby") {
        if (socket.id) {  // Ha mi vagyunk a kilépő játékos
            setJoined(false);
            setLobbyId("");
            setPlayers({});
            setGameState(null);
            setGrid(emptyGrid());
            setColors(emptyColors());
            setCurrentRow(0);
            setInputIndex(0);
            setFinalResults(null);
        }
    }
  };

  const handleInput = (char) => {
    if (currentRow < 6 && inputIndex < 5 && gameState?.status === "roundStarted") {
      const newGrid = [...grid];
      if (!newGrid[currentRow]) return; // Ellenőrzés hozzáadva
      newGrid[currentRow][inputIndex] = char.toUpperCase();
      setGrid(newGrid);
      setInputIndex(prev => prev + 1);
    }
  };

  const handleBackspace = () => {
    if (inputIndex > 0) {
      const updated = [...grid];
      updated[currentRow][inputIndex - 1] = "";
      setGrid(updated);
      setInputIndex(inputIndex - 1);
    }
  };

  const submitGuess = () => {
    // Csak akkor küldjük el a tippet, ha még nem értük el a 6. sort
    if (currentRow < 6) {
        const guess = grid[currentRow].join("");
        if (guess.length === 5) {
            emit("submitGuess", { guess, rowIndex: currentRow });
        }
    }
};

  const closeLobby = () => {
    if (isHost) {
      emit("closeLobby");
    }
  };

  const handleSettingsChange = (e) => {
    const { name, value } = e.target;
    setGameSettings(prev => ({
      ...prev,
      [name]: parseInt(value)
    }));
  };

  const handleStartGame = () => {
    if (!isHost) return;
    
    // Először elküldjük a beállításokat
    emit("changeLobbyParams", gameSettings);
    
    // Majd kis késleltetéssel indítjuk a játékot
    setTimeout(() => {
      emit("startGame");
    }, 100);
  };

  const renderCell = (char, color, i) => {
    let colorClass = '';
    switch(color) {
      case 'green':
        colorClass = 'bg-success text-white';
        break;
      case 'yellow':
        colorClass = 'bg-warning';
        break;
      case 'grey':
        colorClass = 'bg-secondary text-white';
        break;
      default:
        colorClass = '';
    }
    return (
      <div key={i} className={`wordle-cell ${colorClass}`}>{char}</div>
    );
  };

  const renderRow = (row, i) => (
    <div key={i} className="d-flex justify-content-center mb-1">
      {row.map((char, j) => renderCell(char, colors[i][j], j))}
    </div>
  );

  const renderScoreboard = () => (
    <div className="col-md-4">
      <h5 className="text-warning mb-3">Játékosok</h5>
      <ul className="list-group animate__animated animate__fadeIn">
        {Object.entries(players)
          .sort(([,a], [,b]) => (b.score || 0) - (a.score || 0))
          .map(([id, player]) => (
            <li key={id} className="list-group-item bg-dark text-white d-flex justify-content-between align-items-center mb-2">
              <span>{player.username}</span>
              <span className="badge bg-success">{player.score || 0} pt</span>
            </li>
          ))}
      </ul>
    </div>
  );

  const renderPlayerList = () => (
    <ul className="list-group mt-3">
      {Object.entries(players).map(([id, player]) => (
        <li key={id} className="list-group-item bg-dark text-white d-flex justify-content-between align-items-center">
          <span>
            {player.username} 
            {player.isHost && '👑'}
          </span>
          {/* Host átadás gomb csak akkor jelenik meg, ha:
              1. A jelenlegi felhasználó a host (isHost === true)
              2. Nem a saját neve mellett vagyunk (id !== socket.id) */}
          {isHost && id !== socket.id && (
            <button 
              onClick={() => emit("transferHost", { toPlayerId: id })}
              className="btn btn-sm btn-outline-warning"
            >
              Host átadása
            </button>
          )}
        </li>
      ))}
    </ul>
  );

  const keyboard = [
    ['Q', 'W', 'E', 'R', 'T', 'Y', 'U', 'I', 'O', 'P'],
    ['A', 'S', 'D', 'F', 'G', 'H', 'J', 'K', 'L'],
    ['ENTER', 'Z', 'X', 'C', 'V', 'B', 'N', 'M', '⌫']
  ];

  const renderKeyboard = () => (
    <div className="mt-4">
      {keyboard.map((row, i) => (
        <div key={i} className="d-flex justify-content-center mb-2">
          {row.map((key) => (
            <button
              key={key}
              className="btn btn-dark mx-1"
              onClick={() => {
                if (key === '⌫') handleBackspace();
                else if (key === 'ENTER') submitGuess();
                else handleInput(key);
              }}
            >
              {key}
            </button>
          ))}
        </div>
      ))}
    </div>
  );

  // Alert komponens módosítása
  const Alert = ({ message, type }) => (
    <div className={`alert alert-${type} animate__animated animate__fadeIn`} role="alert">
      {message}
    </div>
  );

  // Error state és useEffect módosítása
  useEffect(() => {
    if (error) {
      const timer = setTimeout(() => {
        setError(null);
      }, 5000);
      return () => clearTimeout(timer);
    }
  }, [error]);

  // Handle functions módosítása
  const handleCreateLobby = () => {
    if (!username.trim()) {
      setError("Kérlek adj meg egy felhasználónevet!");
      return;
    }
    emit("createLobby", { username });
  };

  const handleJoinLobby = () => {
    if (!username.trim()) {
      setError("Kérlek adj meg egy felhasználónevet!");
      return;
    }
    if (!lobbyId.trim()) {
      setError("Kérlek adj meg egy lobby kódot!");
      return;
    }
    emit("joinLobby", { username, lobbyId });
  };

  // Főmenü módosítása
  if (!joined) {
    return (
      <div className="d-flex align-items-center justify-content-center min-vh-100">
        <div className="text-center">
          <h1 className="text-success animate__animated animate__pulse">WordlePVP</h1>
          {error && (
            <div className="mb-3">
              <Alert message={error} type="danger" />
            </div>
          )}
          <div className="card p-4 custom-card animate__animated animate__zoomIn">
            <input 
              value={username} 
              onChange={(e) => setUsername(e.target.value)} 
              placeholder="Felhasználónév" 
              className="form-control mb-3" 
            />
            <button 
              onClick={handleCreateLobby} 
              className="btn btn-success w-100 mb-2"
              disabled={!username.trim()}
            >
              🎮 Lobby létrehozása
            </button>
            <input 
              value={lobbyId} 
              onChange={(e) => setLobbyId(e.target.value)} 
              placeholder="Lobby ID" 
              className="form-control mb-2" 
            />
            <button 
              onClick={handleJoinLobby} 
              className="btn btn-warning w-100"
              disabled={!username.trim() || !lobbyId.trim()}
            >
              🔗 Csatlakozás
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Várakozó képernyő renderelése
  if (!gameState || gameState.status === "waiting") {
    return (
      <div className="container-fluid app-bg text-white min-vh-100 d-flex align-items-center justify-content-center">
        <div className="col-12 col-md-8 col-lg-6">
          <div className="card bg-dark p-4 lobby-card">
            <div className="d-flex flex-column flex-md-row justify-content-between align-items-center mb-4">
              <div className="mb-3 mb-md-0">
                <h3 className="mb-0 text-white">Lobby kód: {lobbyId}</h3>
              </div>
              <div className="d-flex gap-2">
                <button onClick={() => emit("leaveLobby")} className="btn btn-danger">
                  Kilépés
                </button>
                {isHost && (
                  <button onClick={closeLobby} className="btn btn-danger">
                    Lobby bezárása
                  </button>
                )}
              </div>
            </div>

            {isHost && (
              <div className="settings-container mb-4 animate__animated animate__fadeIn">
                <h5 className="text-warning mb-3">Játék beállítások</h5>
                <div className="mb-3">
                  <label className="form-label">Kör időtartama (5-300 mp)</label>
                  <input
                    type="number"
                    name="roundTime"
                    value={gameSettings.roundTime}
                    onChange={handleSettingsChange}
                    min="5"
                    max="300"
                    className="form-control bg-dark text-white"
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label">Körök száma (1-10)</label>
                  <input
                    type="number"
                    name="numberOfRounds"
                    value={gameSettings.numberOfRounds}
                    onChange={handleSettingsChange}
                    min="1"
                    max="10"
                    className="form-control bg-dark text-white"
                  />
                </div>
                <button 
                  className="btn btn-success w-100" 
                  onClick={handleStartGame}
                >
                  🚀 Játék indítása
                </button>
              </div>
            )}

            <div className="players-container">
              <h5 className="text-white mb-3">Játékosok:</h5>
              <ul className="list-group">
                  {Object.entries(players).length > 0 ? (
                      Object.entries(players).map(([id, player]) => (
                          <li key={id} 
                              className="list-group-item bg-dark text-white d-flex justify-content-between align-items-center">
                              <span>
                                  {player.username} 
                                  {player.isHost && '👑'}
                              </span>
                          </li>
                      ))
                  ) : (
                      <li className="list-group-item bg-dark text-white">
                          Várakozás játékosokra...
                      </li>
                  )}
              </ul>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Módosítsuk a játék nézet részt:
  if (gameState?.status === "roundStarted" || gameState?.status === "gameStarted") {
    return (
        <div className="container-fluid app-bg text-white min-vh-100 p-4">
            <div className="row mt-3">
                <div className="col-md-8">
                    <div className="d-flex justify-content-between mb-3">
                        <div>
                            <strong>Lobby ID:</strong> {lobbyId}
                            <button onClick={() => emit("leaveLobby")} className="btn btn-sm btn-danger ms-3">
                                Kilépés
                            </button>
                            {/* Csak a hostnak jelenjen meg a lobby bezárása gomb */}
                            {isHost && (
                                <button onClick={closeLobby} className="btn btn-sm btn-danger ms-2">
                                    Lobby bezárása
                                </button>
                            )}
                        </div>
                        <div className="game-info text-center">
                            <h5 className="mb-0">
                                Kör: {gameState?.currentRound || 1}/{gameSettings.numberOfRounds}
                            </h5>
                            <div className="time-left">
                                Hátralévő idő: {gameState?.timeLeft || 0} mp
                            </div>
                        </div>
                    </div>
                    <div>{grid.map((row, i) => renderRow(row, i))}</div>
                    {renderKeyboard()}
                </div>
                {renderScoreboard()}
            </div>
        </div>
    );
  }

  // Játék nézet módosítása - szó megjelenítése körök között
  if (gameState?.status === "showingWord") {
    return (
      <div className="container-fluid app-bg text-white min-vh-100 p-4">
        <div className="d-flex justify-content-center align-items-center min-vh-100">
          <div className="text-center animate__animated animate__fadeIn">
            <h2>Az előző kör szava:</h2>
            <h1 className="display-1 text-warning mb-4">{gameState.previousWord}</h1>
            <p>Következő kör hamarosan kezdődik...</p>
          </div>
        </div>
      </div>
    );
  }

  // Játék vége nézet
  if (gameState?.status === "gameEnded") {
    return (
      <div className="min-vh-100 app-bg text-white d-flex align-items-center justify-content-center">
        <div className="text-center">
          <h1 className="display-1 text-warning mb-5 animate__animated animate__bounceIn">
            🏆 Játék vége!
          </h1>
          <div className="scoreboard-container animate__animated animate__zoomIn">
            {Object.entries(players)
              .sort(([, a], [, b]) => b.score - a.score)
              .map(([id, player], index) => (
                <div 
                  key={id}
                  className="scoreboard-item mb-4 animate__animated animate__fadeInRight"
                  style={{animationDelay: `${index * 0.2}s`}}
                >
                  <h2 className="text-white">
                    {index === 0 && "🥇 "}
                    {index === 1 && "🥈 "}
                    {index === 2 && "🥉 "}
                    {player.username}: {player.score} pont
                  </h2>
                </div>
              ))}
          </div>
        </div>
      </div>
    );
  }
};

export default App;

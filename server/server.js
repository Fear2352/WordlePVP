// Express és Socket.io beállítások
const express = require("express");
const cors = require("cors");
const cookieParser = require("cookie-parser");
const http = require("http");
const { Server } = require("socket.io");

const app = express();
const server = http.createServer(app);

// CORS beállítások javítása
app.use(cors({
    origin: "http://localhost:3000",
    credentials: true
}));

app.use(cookieParser());
app.use(express.json());

// Socket.io beállítások javítása
const io = new Server(server, {
    cors: {
        origin: "http://localhost:3000",
        methods: ["GET", "POST"],
        credentials: true
    }
});

let lobbies = {};

// Cookie parameters
const cookiecharacters = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
const cookieLength = 32;

// Lobby parameters
const lobbyCharacters = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ";

// Cookie authentication
io.use((socket, next) => {
    // Get playerId cookie
    let playerId = socket.request.cookies?.playerId;

    // If playerId does not exists or in bad format create one 
    if (!playerId || playerId.length !== cookieLength || ![...playerId].every(char => cookiecharacters.includes(char))) {
        playerId = generateCookie();
    }

    // Set playerId to socket at server and frontend
    socket.playerId = playerId;
    socket.handshake.auth.playerId = playerId;

    // Continue connection
    next();
});

function generateCookie() {
    // Generate cookie
    let cookie = "";
    for (let i = 0; i < cookieLength; i++) {
        cookie += cookiecharacters.charAt(Math.floor(Math.random() * cookiecharacters.length));
    }

    return cookie;
}

// Communications
io.on("connection", (socket) => {
    console.log(`Player connected: id:${socket.id},  playerId:${socket.playerId}`);

    // Set cookie
    socket.emit("setCookie", { playerId: socket.playerId });

    // Notify connection
    socket.emit("connected");

    // Handle incoming traffic
    socket.on("createLobby", (data) => {
        try {
            createLobby(socket, data);
        } catch (error) {
            console.error("Socket create lobby error:", error);
            socket.emit("error", "Váratlan hiba történt");
        }
    });

    socket.on("joinLobby", ({ lobbyId, username }) => {
        // Join lobby
        joinLobby(socket, lobbyId, username);
    });

    socket.on("changeLobbyParams", (data) => {
        // Change lobby parameters
        changeLobbyParams(socket, data);  // Itt a teljes data objektumot küldjük át
    });

    socket.on("startGame", () => {
        // Start game loop
        startGame(socket);
    });

    socket.on("submitGuess", ({ guess }) => {
        // Submit guess
        submitGuess(socket, guess);
    });

    socket.on("closeLobby", () => {
        // Close lobby
        closeLobby(socket);
    });

    socket.on("leaveLobby", () => {
        // Leave lobby
        leaveLobby(socket);
    });

    socket.on("disconnect", () => {
        // Disconnect
        disconnect(socket);
    });

    socket.on("reconnect", () => {
        // Reconnect
        reconnect(socket);
    })
});

//route
function createLobby(socket, { username }) {
    try {
        const lobbyId = generateLobbyId();
        
        // Explicit number conversion a kezdeti értékeknél
        lobbies[lobbyId] = {
            hostId: socket.playerId,
            players: {},
            game: {
                active: false,
                status: "waiting",
                roundTime: 30,          // Alapértelmezett érték
                numberOfRounds: 5,      // Alapértelmezett érték
                rounds: []
            }
        };

        // Add the host player
        lobbies[lobbyId].players[socket.playerId] = {
            socketId: socket.id,
            username: username,
            score: 0,
            isHost: true
        };

        // Join socket to lobby
        socket.lobbyId = lobbyId;
        socket.join(lobbyId);

        // Notify clients - fontos a sorrend!
        socket.emit("lobbyCreated", {
            lobbyId: lobbyId,
            players: lobbies[lobbyId].players
        });

        socket.emit("joinedLobby", {
            lobbyId: lobbyId,
            players: lobbies[lobbyId].players
        });

        // Log for debugging
        console.log(`Lobby created: ${lobbyId}, Host: ${username}`);
        console.log("Lobby state:", lobbies[lobbyId]);

    } catch (error) {
        console.error("Create lobby error:", error);
        socket.emit("error", "Hiba történt a lobby létrehozásakor");
    }
}
   
function generateLobbyId() {
    // Generate lobbyId until id is unique 
    while (true) {
        let lobbyId = "";
        for (let i = 0; i < 8; i++) {
            lobbyId += lobbyCharacters.charAt(Math.floor(Math.random() * lobbyCharacters.length));
        }
        lobbyId = lobbyId.toUpperCase();
        if (!Object.keys(lobbies).includes(lobbyId)) {
            return lobbyId;
        }
    }
}

//route
function joinLobby(socket, lobbyId, username) {
    // Check username
    username = sanitizeUsername(username);
    if (username.length === 0) {
        return socket.emit("errNoUsername", "No username");
    }

    // Check if lobby exists
    if (!lobbies[lobbyId]) {
        return socket.emit("errNoLobby", "Lobby does not exist.");
    }

    // Check if players are waiting
    if (lobbies[lobbyId].game.active) {
        return socket.emit("errGameStarted", "The game has already started.");
    }

    // Create player
    lobbies[lobbyId].players[socket.playerId] = {
        socketId: socket.id,
        status: "connected",
        username: username,
        score: 0,
        roundScore: 0,
        guessesLeft: 0
    }

    // Create socket room and alert players
    socket.lobbyId = lobbyId;
    socket.join(socket.lobbyId);
    socket.emit("joinedLobby", { lobbyId: socket.lobbyId });
    io.to(socket.lobbyId).emit("playerJoined", { players: lobbies[socket.lobbyId].players });
}

function sanitizeUsername(name) {
    if (typeof name !== "string") return "";
    return name.trim().replace(/[^a-zA-Z0-9 _]/g, "").slice(0, 20);
}

//route
function changeLobbyParams(socket, params) {
    const { roundTime, numberOfRounds } = params;
    
    // Check if lobby exists
    if (!lobbies[socket.lobbyId]) {
        return socket.emit("errNoLobby", "Lobby does not exist."); 
    }

    // Check if socket in lobby
    if (!lobbies[socket.lobbyId].players[socket.playerId]) {
        return socket.emit("errNotInLobby", "You are not in the lobby.");
    }

    // Check if players are waiting
    if (lobbies[socket.lobbyId].game.active) {
        return socket.emit("errGameStarted", "The game has already started.");
    }

    // Check if socket is host
    if (lobbies[socket.lobbyId].hostId != socket.playerId) {
        return socket.emit("errUnauthorized", "Unauthorized to change lobby params.");
    }

    // Parse values to integers
    const parsedRoundTime = parseInt(roundTime);
    const parsedNumberOfRounds = parseInt(numberOfRounds);

    // Check values
    if (isNaN(parsedRoundTime) || parsedRoundTime < 5 || 300 < parsedRoundTime) {
        return socket.emit("errInvalidRoundTimeParam", "Invalid round time parameter.");
    }

    if (isNaN(parsedNumberOfRounds) || parsedNumberOfRounds < 1 || 10 < parsedNumberOfRounds) {
        return socket.emit("errInvalidRoundsParam", "Invalid number of rounds parameter.");
    }

    // Change parameters
    lobbies[socket.lobbyId].game.roundTime = parsedRoundTime;
    lobbies[socket.lobbyId].game.numberOfRounds = parsedNumberOfRounds;

    console.log("Lobby params changed:", {
        roundTime: parsedRoundTime,
        numberOfRounds: parsedNumberOfRounds
    });

    // Notify clients about the changes
    io.to(socket.lobbyId).emit("lobbyParamsChanged", { 
        roundTime: parsedRoundTime,
        numberOfRounds: parsedNumberOfRounds
    });
}

//route
// Feltételezzük, hogy a socket.on("startGame", ...) meghívja a következő függvényt:
// Például a socket.io kapcsolódáskor
io.on("connection", (socket) => {
  socket.on("startGame", (data) => {
    console.log("startGame event received", data);
    startGame(socket, data);
  });
});

// A fájl elején importáljuk a szólistát:
const wordList = require('./wordList.json');

// Módosítsuk a startGame függvényt:
function startGame(socket) {
    if (!socket.lobbyId || !lobbies[socket.lobbyId]) {
        return socket.emit("error", "Lobby nem létezik");
    }

    const lobby = lobbies[socket.lobbyId];
    
    try {
        // Explicit number conversion és default értékek
        const settings = {
            numberOfRounds: Number(lobby.game.numberOfRounds) || 5,
            roundTime: Number(lobby.game.roundTime) || 30
        };

        // Debug log
        console.log("Game settings before start:", {
            original: lobby.game,
            parsed: settings
        });

        // Játék inicializálása a konvertált értékekkel
        lobby.game = {
            active: true,
            status: "roundStarted",
            currentRound: 1,
            numberOfRounds: settings.numberOfRounds,
            roundTime: settings.roundTime,
            rounds: []
        };

        // Debug log
        console.log("Game initialized with:", lobby.game);

        // Játékosok alaphelyzetbe állítása
        Object.values(lobby.players).forEach(player => {
            player.score = 0;
            player.guessesLeft = 6;
        });

        // Játék indítása
        io.to(socket.lobbyId).emit("gameStarted", {
            numberOfRounds: settings.numberOfRounds,
            timeLeft: settings.roundTime
        });

        // Első kör indítása
        startNewRound(socket.lobbyId);

    } catch (error) {
        console.error("Game start error:", error);
        socket.emit("error", "Hiba történt a játék indításakor");
    }
}

function startNewRound(lobbyId) {
    const lobby = lobbies[lobbyId];
    if (!lobby) return;

    const word = wordList[Math.floor(Math.random() * wordList.length)].toUpperCase();
    
    lobby.game.rounds.unshift({
        word: word,
        startTime: Date.now(),
        guesses: []
    });

    // Játékosok visszaállítása új körre
    Object.values(lobby.players).forEach(player => {
        player.guessesLeft = 6;
    });

    // Előző kör szavának elküldése (ha van)
    const previousWord = lobby.game.rounds[1]?.word;

    io.to(lobbyId).emit("roundStarted", {
        currentRound: lobby.game.currentRound,
        timeLeft: lobby.game.roundTime,
        previousWord: previousWord
    });

    // Új időzítő indítása
    if (lobby.gameLoop) clearInterval(lobby.gameLoop);
    
    lobby.gameLoop = setInterval(() => {
        const currentTime = Date.now();
        const timeLeft = Math.max(0, Math.ceil(
            lobby.game.roundTime - (currentTime - lobby.game.rounds[0].startTime) / 1000
        ));

        io.to(lobbyId).emit("updateGameState", {
            timeLeft: timeLeft,
            currentRound: lobby.game.currentRound,
            totalRounds: lobby.game.numberOfRounds
        });

        if (timeLeft <= 0) {
            clearInterval(lobby.gameLoop);
            endRound(lobbyId);
        }
    }, 1000);
}

function endRound(lobbyId) {
    const lobby = lobbies[lobbyId];
    if (!lobby) return;

    clearInterval(lobby.gameLoop);

    // Aktuális kör szavának elküldése
    io.to(lobbyId).emit("roundEnded", {
        word: lobby.game.rounds[0].word
    });

    // Ellenőrizzük a beállított körök számát
    if (lobby.game.currentRound >= lobby.game.numberOfRounds) {
        console.log("Game ended:", {
            current: lobby.game.currentRound,
            total: lobby.game.numberOfRounds
        });
        
        // Játék vége után visszaállítjuk a lobby alapállapotát
        setTimeout(() => {
            // Alapállapot visszaállítása
            lobby.game = {
                active: false,
                status: "waiting",
                roundTime: lobby.game.roundTime,    // Megtartjuk az utolsó beállításokat
                numberOfRounds: lobby.game.numberOfRounds,
                rounds: []
            };

            // Értesítjük a klienseket
            io.to(lobbyId).emit("gameEnded", {
                result: lobby.players
            });
            
            // Debug log
            console.log("Lobby reset to waiting state with settings:", {
                roundTime: lobby.game.roundTime,
                numberOfRounds: lobby.game.numberOfRounds
            });
        }, 5000);
    } else {
        lobby.game.currentRound++;
        setTimeout(() => startNewRound(lobbyId), 5000);
    }
}

function updateScore(lobbyId) {
    // Get current round's guesses
    let roundGuesses = lobbies[lobbyId].game.rounds[0].guesses;
    
    Object.keys(lobbies[lobbyId].players).forEach((playerId) => {
        let playerLastGuess = roundGuesses.filter(g => g.playerId === playerId).pop();
        if (playerLastGuess) {
            let score = calculateScore(lobbyId, playerLastGuess.guess);
            lobbies[lobbyId].players[playerId].score += score;
        }
    });
    
    // Send updated scores to all players
    io.to(lobbyId).emit("updatePlayers", { players: lobbies[lobbyId].players });
}

function calculateScore(lobbyId, guess) {
    const word = lobbies[lobbyId].game.rounds[0].word.toUpperCase();
    guess = guess.toUpperCase();
    let score = 0;
    const wordArray = [...word];
    const guessArray = [...guess];

    // Először a zöld betűket számoljuk
    for (let i = 0; i < 5; i++) {
        if (guessArray[i] === wordArray[i]) {
            score += 5;  // Zöld betű: 5 pont
            wordArray[i] = null;
            guessArray[i] = null;
        }
    }

    // Majd a sárga betűket
    for (let i = 0; i < 5; i++) {
        if (guessArray[i]) {
            const index = wordArray.indexOf(guessArray[i]);
            if (index !== -1) {
                score += 2;  // Sárga betű: 2 pont
                wordArray[index] = null;
            }
        }
    }

    return score;
}

function checkForWinner(lobbyId) {
    // Check each player if the threshold is reached
    return Object.values(lobbies[lobbyId].players).some(player => 
        player.score >= lobbies[lobbyId].game.pointsToWin
    );
}

function cleanupAfterGame(lobbyId) {
    const lobby = lobbies[lobbyId];
    if (!lobby) return;

    const disconnectedIds = [];

    // Remove disconnected players
    Object.keys(lobby.players).forEach((playerId) => {
        if (lobby.players[playerId].status === "disconnected") {
            disconnectedIds.push(playerId);
            delete lobby.players[playerId];
        }
    });

    // Notify about removed players
    if (disconnectedIds.length > 0) {
        io.to(lobbyId).emit("playerRemoved", { players: lobby.players });
    }

    const remainingIds = Object.keys(lobby.players);

    // If no players left, delete the lobby
    if (remainingIds.length === 0) {
        delete lobbies[lobbyId];
        return;
    }

    // If host was removed, assign new host
    if (disconnectedIds.includes(lobby.hostId)) {
        const newHostId = remainingIds[0];
        const newHostSocket = io.sockets.sockets.get(lobby.players[newHostId].socketId);
        lobby.hostId = newHostId;

        if (newHostSocket) newHostSocket.emit("promotedToHost");
        io.to(lobbyId).emit("newHost", { newHostId });
    }
}

//route
function submitGuess(socket, guess) {
    try {
        const lobby = lobbies[socket.lobbyId];
        if (!lobby) return;

        const currentWord = lobby.game.rounds[0].word.toUpperCase();
        const guessUpper = guess.toUpperCase();

        // Pontszámítás
        let score = 0;
        const result = new Array(5).fill(null);
        const wordArray = [...currentWord];

        // Zöld betűk
        for (let i = 0; i < 5; i++) {
            if (guessUpper[i] === currentWord[i]) {
                result[i] = { letter: guessUpper[i], status: 'green' };
                wordArray[i] = null;
                score += 5;  // Zöld betű: 5 pont
            }
        }

        // Sárga és szürke betűk
        for (let i = 0; i < 5; i++) {
            if (!result[i]) {
                const letterIndex = wordArray.indexOf(guessUpper[i]);
                if (letterIndex !== -1) {
                    result[i] = { letter: guessUpper[i], status: 'yellow' };
                    wordArray[letterIndex] = null;
                    score += 2;  // Sárga betű: 2 pont
                } else {
                    result[i] = { letter: guessUpper[i], status: 'grey' };
                }
            }
        }

        // Pontszám hozzáadása
        lobby.players[socket.playerId].score += score;

        // Tipp mentése
        lobby.game.rounds[0].guesses.push({
            playerId: socket.playerId,
            guess: guessUpper,
            result: result,
            score: score
        });

        // Eredmények küldése
        socket.emit("guessResult", { result });
        
        // Pontszámok frissítése minden játékosnál
        io.to(socket.lobbyId).emit("updatePlayers", { 
            players: lobby.players 
        });

    } catch (error) {
        console.error("Submit guess error:", error);
    }
}

//route
function closeLobby(socket) {
    if (!socket.lobbyId || !lobbies[socket.lobbyId]) return;
    if (lobbies[socket.lobbyId].hostId !== socket.playerId) return;

    const lobby = lobbies[socket.lobbyId];

    // Host státusz törlése a bezáró játékosnál és a player.isHost tulajdonság eltávolítása
    if (lobby.players[socket.playerId]) {
        delete lobby.players[socket.playerId].isHost;
    }
    // Töröljük a lobby host azonosítóját is a socket-ből
    delete socket.wasHost;
    lobby.hostId = null;

    // Clear any existing game intervals
    if (lobby.gameLoop) {
        clearInterval(lobby.gameLoop);
        lobby.gameLoop = null;
    }

    // Notify all players
    io.to(socket.lobbyId).emit("lobbyClosed", {});

    // Delete the lobby
    delete lobbies[socket.lobbyId];

    console.log(`Lobby closed: ${socket.lobbyId}, host status removed from player: ${socket.playerId}`);
}

//route
function disconnect(socket) {
    if (!socket.lobbyId || !lobbies[socket.lobbyId]) return;

    const lobby = lobbies[socket.lobbyId];

    // Mark player as disconnected
    if (lobby.players[socket.playerId]) {
        lobby.players[socket.playerId].status = "disconnected";
    }

    console.log(`Player disconnected: ${socket.playerId}`);

    // If the game is active, update the score and check for a winner
    if (lobby.game.active) {
        updateScore(socket.lobbyId);

        const winnerExists = checkForWinner(socket.lobbyId);
        if (winnerExists) {
            const winnerId = Object.keys(lobby.players).find(playerId => lobby.players[playerId].score >= lobby.game.pointsToWin);
            io.to(socket.lobbyId).emit("gameEnded", { winnerId });
        }
    }

    // Cleanup after the game if needed
    cleanupAfterGame(socket.lobbyId);
}

//route
function reconnect(socket) {
    if (!socket.lobbyId || !lobbies[socket.lobbyId]) return;

    const lobby = lobbies[socket.lobbyId];

    // Mark player as connected
    if (lobby.players[socket.playerId]) {
        lobby.players[socket.playerId].status = "connected";
    }

    console.log(`Player reconnected: ${socket.playerId}`);

    // Notify all players in the lobby
    io.to(socket.lobbyId).emit("playerReconnected", { playerId: socket.playerId });
}

//route
function leaveLobby(socket) {
    if (!socket.lobbyId || !lobbies[socket.lobbyId]) return;
    
    const lobby = lobbies[socket.lobbyId];
    
    console.log("Before leave:", {
        players: lobby.players,
        hostId: lobby.hostId,
        leavingPlayer: socket.playerId
    });

    // Ha a kilépő játékos host volt, töröljük az isHost tulajdonságát
    if (lobby.players[socket.playerId]) {
        delete lobby.players[socket.playerId].isHost;
    }

    // Játékos törlése
    delete lobby.players[socket.playerId];
    
    // Ha a host lépett ki és van még játékos
    if (lobby.hostId === socket.playerId && Object.keys(lobby.players).length > 0) {
        // Az első megmaradt játékos lesz az új host
        const newHostId = Object.keys(lobby.players)[0];
        
        // Host státusz frissítése
        lobby.hostId = newHostId;
        lobby.players[newHostId].isHost = true;

        console.log("New host assigned:", {
            newHostId,
            socketId: lobby.players[newHostId].socketId
        });

        // Értesítjük a klienseket az új hostról
        io.to(socket.lobbyId).emit("hostChanged", {
            newHostId: lobby.players[newHostId].socketId,
            players: lobby.players
        });
    }

    // Csak a kilépő játékosnak küldjük el a leftLobby eseményt
    socket.emit("leftLobby");

    // A többieknek csak a frissített játékoslistát küldjük
    io.to(socket.lobbyId).emit("playerLeft", {
        players: lobby.players
    });

    // Ha nem maradt játékos, csak akkor töröljük a lobbyt
    if (Object.keys(lobby.players).length === 0) {
        if (lobby.gameLoop) {
            clearInterval(lobby.gameLoop);
        }
        delete lobbies[socket.lobbyId];
    }

    socket.leave(socket.lobbyId);
    socket.lobbyId = null;
}

server.listen(3001, () => {
    console.log("Server running on port 3001");
});


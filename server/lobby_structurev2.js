// Inputs
const lobbyId = "JGJVEU53GA1";

const socket = socket;
const cookie = cookie;
const username = username;

const roundTime = roundTime;
const pointsToWin = pointsToWin;
const randomWord = randomWord;
const guessWord = guessWord;

const lobbiesStructure = {
    lobbyId: {
        hostId: cookie,
        players: {
            cookie: {
                socketId: socket.id,
                status: "connected", // connected, disconnected
                username: username,
                score: 0,
                roundScore: 0,
                guessesLeft: 0
            },
            cookie: {},
            cookie: {}
        },
        game: {
            active: true, // true, false
            status: "waiting", // waiting, gameStarted, roundStarted, roundEnded, roundResults, gameEnded 
            roundTime: roundTime,
            pointsToWin: pointsToWin,
            rounds: [
                {
                    roundStartTime: time,
                    word: randomWord,
                    guesses: [
                        {playerId: cookie, guess: guessWord},
                        {playerId: cookie, guess: guessWord},
                        {playerId: cookie, guess: guessWord}
                    ]
                },
                {
                    roundStartTime: time,
                    word: randomWord,
                    guesses: [
                        {playerId: cookie, guess: guessWord}
                    ]
                }
            ]
        }
    }
}

const lobbies = {};

// Default
lobbies[lobbyId] = {
    hostId: cookie,
    players: {
        [cookie]: {
            socketId: socket.id,
            status: "connected", 
            username: username,
            score: 0,
            roundScore: 0,
            guessesLeft: 0
        }
    },
    game: {
        active: false,
        status: "waiting",
        roundTime: 30,
        pointsToWin: 300,
        rounds: []
    }
}
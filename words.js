"use strict";

// The bundles. Each is a name and a list of words, and gets its own button in the game.
// Add words freely, in quotes with a comma after each; order does not matter.
const WORDS = {
  // PLACEHOLDERS: replace these with the real Dilli words
  Dilli: ["Ravi Kishan", "Koffee with Karan", "Baahubali", "Kattapa", "Simmi Aunty", "Salman Khan","Ooo Bhaisaaaab", "Tirri", "Momos", "Seedhe maut", "Bharg",
     "Chaar diwari", "Aditya Rikhari", "Chandni chowk", "Chhole bhature", "Thar", "Metro", "Delhi Public School", "Bhenchod",
     "Thhule", "Rishwat", "Theke", "Khamba", "Rohini", "Burari", "Benarsi Patiala", "Challaan", "Hauz Khas", "Telegram", "Lajpat Nagar", "Majnu Ka Tilla",
      "CP (Connaught Place)", "Banta", "Jugaad", "Chhapri", "Nibba", "Gedi", "Panga", "Bakchodi", "Jhaant Barabar", "Kalesh", "Chomu", "Bawli Gaand", "Cyber Hub", "Zomato", "Kulhad chai", "Dolma Aunty",
      "Paranthe Wali Gali","Yashwant", "Bun maska", "Jaegar bomb", "Chakhna", "Sutta", "Elfbar", "Karan Aujla", "Diljeet Dosanjh", "Honey Singh", "Delulu","Murthal","Jamnapaar", "Car O Bar","South Delhi/Bombay","Poo (from K3G)", "Shinchan","Orry", "Samay Raina"
  ],

  Sports: [
    // sports
    "Basketball", "Football", "Baseball", "Cricket", "Tennis", "Table tennis", "Badminton", "Volleyball",
    "Golf", "Boxing", "Wrestling", "Karate", "Judo", "Fencing", "Archery", "Swimming", "Diving", "Surfing",
    "Rowing", "Sailing", "Water polo", "Skiing", "Snowboarding", "Ice hockey", "Figure skating", "Curling",
    "Bobsled", "Skateboarding", "Cycling", "Marathon", "Hurdles", "Relay race", "Pole vault", "High jump",
    "Long jump", "Javelin", "Shot put", "Gymnastics", "Weightlifting", "Rugby", "Bowling", "Darts",
    "Snooker", "Rock climbing", "Horse racing", "Formula One", "Sumo", "Tug of war",
    // moves and moments
    "Slam dunk", "Free throw", "Home run", "Penalty kick", "Hat trick", "Bicycle kick", "Red card",
    "Offside", "Hole in one", "Knockout", "Touchdown", "Match point", "Photo finish", "Overtime",
    "Own goal", "Backflip", "Mexican wave", "Half time",
    // people and things
    "Referee", "Goalkeeper", "Cheerleader", "Coach", "Mascot", "Caddie", "Trophy", "Gold medal", "Podium",
    "Whistle", "Scoreboard", "Locker room", "Trampoline", "Boxing gloves", "Olympic torch", "Shuttlecock",
    // stars of the 90s
    "Michael Jordan", "Mike Tyson", "Andre Agassi", "Steffi Graf", "Pete Sampras", "Tiger Woods",
    "Michael Schumacher", "Ronaldo", "Sachin Tendulkar", "Shaquille O'Neal", "Tony Hawk", "Wayne Gretzky",
  ],
};

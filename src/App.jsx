import { useEffect, useState } from "react";
import io from "socket.io-client";

// READY FOR PRODUCTION: Uses Environment variables if deployed
const BACKEND_URL = import.meta.env.VITE_BACKEND_URL || "http://localhost:3001";
const socket = io.connect(BACKEND_URL);

const PlayingCard = ({ card, hidden, index = 0, totalCards = 2 }) => {
  const isPLO = totalCards === 4;
  const angles = isPLO ? ["-15deg", "-5deg", "5deg", "15deg"] : ["-5deg", "5deg"];
  const shifts = isPLO ? ["-40px", "-10px", "20px", "50px"] : ["-15px", "15px"];
  
  const rotation = angles[index] || "0deg";
  const translateX = shifts[index] || "0px";

  const style = { 
      transform: `translateX(${translateX}) rotate(${rotation})`,
      zIndex: index 
  };

  if (hidden) return (
    <div className="card card-back deal-anim" style={style}>
      <div className="card-pattern"></div>
    </div>
  );
  
  const isRed = card.suit === "♥" || card.suit === "♦";
  return (
    <div className={`card ${isRed ? "text-red" : "text-black"} deal-anim`} style={style}>
      <div className="card-top">{card.value}</div>
      <div className="card-center">{card.suit}</div>
      <div className="card-bottom">{card.value}</div>
    </div>
  );
};

function App() {
  const [gameState, setGameState] = useState(null);
  const [myId, setMyId] = useState("");
  const [sliderValue, setSliderValue] = useState(0);

  const [nickname, setNickname] = useState("");
  const [tempName, setTempName] = useState("");
  const [showLedger, setShowLedger] = useState(false);

  const [pendingSeat, setPendingSeat] = useState(null); 
  const [buyInAmount, setBuyInAmount] = useState(1000);
  const [showSettings, setShowSettings] = useState(false);
  const [localSettings, setLocalSettings] = useState({});

  useEffect(() => {
    socket.on("connect", () => setMyId(socket.id));
    socket.on("game_update", (data) => {
        setGameState(data);
        setLocalSettings(data.settings);
    });
    return () => { socket.off("connect"); socket.off("game_update"); };
  }, []);

  if (!gameState) return <div className="loading">Connecting to Casino Floor...</div>;

  if (!nickname) {
      return (
          <div className="poker-room" style={{justifyContent: 'center'}}>
               <style>{`
                  body { margin: 0; background: radial-gradient(circle at 50% 30%, #1e1e2f 0%, #0b0b12 100%); font-family: 'Inter', sans-serif; color: white;}
                  .welcome-box { background: rgba(20,20,30,0.9); padding: 40px; border-radius: 20px; text-align: center; border: 1px solid rgba(255,255,255,0.1); box-shadow: 0 20px 50px rgba(0,0,0,0.8); }
                  .welcome-input { font-size: 20px; padding: 15px; margin: 20px 0; width: 80%; border-radius: 10px; border: none; text-align: center; font-weight: bold;}
                  .welcome-btn { background: #4ade80; color: #000; font-size: 18px; font-weight: 800; padding: 15px 40px; border: none; border-radius: 10px; cursor: pointer; transition: 0.2s;}
                  .welcome-btn:hover { background: #22c55e; transform: translateY(-2px); }
               `}</style>
               <div className="welcome-box">
                   <h1 style={{margin: 0, fontSize: 36}}>♠️ The Poker Room ♣️</h1>
                   <p style={{color: '#aaa'}}>Enter a nickname to join the table</p>
                   <input className="welcome-input" placeholder="Player Name" value={tempName} onChange={e => setTempName(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && tempName && setNickname(tempName)}/>
                   <br/>
                   <button className="welcome-btn" onClick={() => tempName && setNickname(tempName)}>Enter Room</button>
               </div>
          </div>
      );
  }

  const mySeatIndex = gameState.seats.findIndex(s => s && s.id === myId);
  const amISitting = mySeatIndex !== -1;
  const myPlayer = amISitting ? gameState.seats[mySeatIndex] : null;
  const isMyTurn = amISitting && gameState.turnSeat === mySeatIndex;
  const isShowdown = gameState.phase === "showdown";

  const formatMoney = (amount) => {
      const isNeg = amount < 0;
      const abs = Math.abs(amount);
      const val = gameState.settings.formatAsCents ? (abs / 100).toFixed(2) : abs;
      return (isNeg ? "-" : "") + "$" + val;
  };

  const currentBetToMatch = gameState.currentBet || 0;
  const myCurrentBet = myPlayer ? myPlayer.currentBet : 0;
  const amountToCall = Math.max(0, currentBetToMatch - myCurrentBet);
  const myTotalChips = myPlayer ? myPlayer.chips + myPlayer.currentBet : 0;
  
  const bbAmount = gameState.settings.bbAmount;
  let minRaise = currentBetToMatch === 0 ? bbAmount : currentBetToMatch * 2;
  let maxRaise = myTotalChips;

  if (gameState.isBombPot && gameState.settings.bombPotMode === 'plo') {
      const ploMaxBet = gameState.pot + amountToCall + currentBetToMatch;
      if (ploMaxBet < maxRaise) {
          maxRaise = ploMaxBet;
      }
  }

  if (minRaise > maxRaise) minRaise = maxRaise;

  const actualRaise = sliderValue === 0 ? minRaise : Math.max(minRaise, Math.min(maxRaise, sliderValue));
  const canRaise = myPlayer && myTotalChips > currentBetToMatch;

  const getSeatPosition = (seatIndex) => {
    const totalSeats = 6;
    let visualIndex = seatIndex;
    if (amISitting) visualIndex = (seatIndex - mySeatIndex + totalSeats) % totalSeats;
    const angle = (visualIndex / totalSeats) * 2 * Math.PI + (Math.PI / 2);
    return {
      left: `calc(50% + ${Math.cos(angle) * 440}px)`,
      top: `calc(50% + ${Math.sin(angle) * 230}px)`,
      transform: "translate(-50%, -50%)"
    };
  };

  const handleAction = (type, amount = 0) => {
      socket.emit("action", { type, amount });
      setSliderValue(0); 
  };

  const initiateSit = (index) => {
      if (amISitting) return;
      setBuyInAmount(gameState.settings.minBuyIn);
      setPendingSeat(index);
  };

  const confirmSit = () => {
      socket.emit("sit", { seatIndex: pendingSeat, buyIn: buyInAmount, nickname });
      setPendingSeat(null);
  };

  const saveSettings = () => {
      socket.emit("update_settings", localSettings);
      setShowSettings(false);
  };

  const forceBombPot = () => {
      socket.emit("force_bomb_pot");
      setShowSettings(false);
  };

  return (
    <div className="poker-room">
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;600;800&display=swap');
        html, body, #root { margin: 0; padding: 0; width: 100vw; height: 100vh; max-width: none; overflow: hidden; background: radial-gradient(circle at 50% 30%, #1e1e2f 0%, #0b0b12 100%); font-family: 'Inter', sans-serif; user-select: none; }
        .poker-room { width: 100%; height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: space-between; padding: 20px 0; box-sizing: border-box; color: white; }

        .modal-overlay { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.8); backdrop-filter: blur(8px); display: flex; align-items: center; justify-content: center; z-index: 1000; overflow-y: auto;}
        .modal-content { background: rgba(20, 20, 30, 0.95); border: 1px solid rgba(255,255,255,0.1); padding: 30px; border-radius: 20px; box-shadow: 0 20px 50px rgba(0,0,0,0.8); width: 450px; text-align: center; max-height: 90vh; overflow-y: auto;}
        .modal-title { margin: 0 0 20px 0; color: #fff; font-size: 24px; font-weight: 800; border-bottom: 1px solid #333; padding-bottom: 10px;}
        .setting-section { margin-bottom: 20px; background: rgba(0,0,0,0.3); padding: 15px; border-radius: 10px; border: 1px solid #333;}
        .setting-section-title { font-size: 12px; color: #fbbf24; text-transform: uppercase; letter-spacing: 2px; margin-bottom: 15px; text-align: left; font-weight: bold;}
        .setting-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; text-align: left; }
        .setting-label { font-size: 14px; color: #ccc; font-weight: 600; }
        .modal-input { width: 80px; padding: 8px; background: rgba(0,0,0,0.5); border: 1px solid #555; color: white; border-radius: 6px; font-weight: bold; text-align: right; }
        .modal-select { padding: 8px; background: rgba(0,0,0,0.5); border: 1px solid #555; color: white; border-radius: 6px; font-weight: bold; }
        .modal-checkbox { width: 20px; height: 20px; cursor: pointer; accent-color: #fbbf24;}

        .table-container { position: relative; width: 1050px; height: 520px; margin: auto; }
        .poker-table { position: absolute; top: 0; left: 0; width: 100%; height: 100%; background: radial-gradient(ellipse at center, #0e7a44 0%, #053b1f 100%); border-radius: 250px; border: 25px solid #1a1a1a; box-shadow: 0 30px 60px rgba(0,0,0,0.8), inset 0 0 30px rgba(0,0,0,1), inset 0 0 0 8px rgba(255,255,255,0.05); display: flex; flex-direction: column; align-items: center; justify-content: center; }
        
        .card { width: 60px; height: 85px; border-radius: 6px; position: absolute; display: flex; flex-direction: column; justify-content: center; align-items: center; font-weight: 800; font-size: 32px; box-shadow: -2px 5px 10px rgba(0,0,0,0.4); background: linear-gradient(135deg, #ffffff 0%, #f0f0f0 100%); border: 1px solid #ddd; transition: transform 0.2s; transform-origin: bottom center;}
        .text-red { color: #e53935; }
        .text-black { color: #111; }
        .card-top { position: absolute; top: 4px; left: 4px; font-size: 14px; line-height: 1; letter-spacing: -1px; }
        .card-center { font-size: 30px; filter: drop-shadow(0 2px 2px rgba(0,0,0,0.1)); }
        .card-bottom { position: absolute; bottom: 4px; right: 4px; font-size: 14px; line-height: 1; transform: rotate(180deg); letter-spacing: -1px; }
        .card-back { background: radial-gradient(circle, #1e88e5 0%, #0d47a1 100%); border: 3px solid white; }
        .card-pattern { width: 100%; height: 100%; opacity: 0.3; background-image: repeating-linear-gradient(45deg, transparent, transparent 4px, #fff 4px, #fff 8px); }
        
        .seat-wrapper { position: absolute; display: flex; flex-direction: column; align-items: center; z-index: 5; transition: all 0.5s cubic-bezier(0.25, 1, 0.5, 1); width: 160px;}
        .empty-seat { width: 70px; height: 70px; border-radius: 50%; border: 2px dashed rgba(255,255,255,0.2); background: rgba(0,0,0,0.2); display: flex; align-items: center; justify-content: center; cursor: pointer; color: rgba(255,255,255,0.4); font-weight: 600; font-size: 14px; backdrop-filter: blur(4px); transition: all 0.2s;}
        .empty-seat:hover { background: rgba(255,255,255,0.1); border-color: #4ade80; color: #4ade80; transform: scale(1.1); box-shadow: 0 0 15px rgba(74, 222, 128, 0.3); }
        
        .player-info { background: rgba(15, 15, 25, 0.75); backdrop-filter: blur(10px); padding: 12px; border-radius: 12px; text-align: center; border: 1px solid rgba(255,255,255,0.1); width: 100%; position: relative; box-shadow: 0 10px 20px rgba(0,0,0,0.6); transition: all 0.3s;}
        .active-turn { border: 1px solid #4ade80; box-shadow: 0 0 20px rgba(74, 222, 128, 0.4), inset 0 0 10px rgba(74, 222, 128, 0.1); }
        .folded { opacity: 0.4; filter: grayscale(100%); }
        .player-name { font-size: 13px; color: #b0bec5; margin-bottom: 4px; font-weight: 600; letter-spacing: 0.5px; text-transform: uppercase; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;}
        .player-chips { font-size: 18px; color: #fbbf24; font-weight: 800; display: flex; align-items: center; justify-content: center; gap: 4px; }
        .player-bet { position: absolute; top: -40px; left: 50%; transform: translateX(-50%); background: rgba(0,0,0,0.8); color: white; padding: 4px 14px; border-radius: 20px; font-size: 14px; border: 1px solid rgba(255,255,255,0.2); font-weight: 800; display: flex; align-items: center; gap: 4px; box-shadow: 0 4px 10px rgba(0,0,0,0.5); }
        
        /* SHOWDOWN CINEMATIC HIGHLIGHTING */
        .is-loser { opacity: 0.3; filter: grayscale(80%); transition: all 0.5s; }
        .is-winner { z-index: 50 !important; }
        .is-winner .player-info { border: 2px solid #fbbf24; box-shadow: 0 0 30px rgba(251, 191, 36, 0.8), inset 0 0 15px rgba(251, 191, 36, 0.2); }

        .dealer-button { position: absolute; top: -12px; right: -12px; width: 26px; height: 26px; background: #fff; color: #000; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-weight: 900; font-size: 13px; border: 2px solid #ccc; box-shadow: 0 4px 6px rgba(0,0,0,0.4); z-index: 10;}
        .role-badge { position: absolute; top: -10px; left: -10px; background: #f59e0b; color: #000; padding: 3px 8px; border-radius: 6px; font-size: 11px; font-weight: 800; box-shadow: 0 4px 6px rgba(0,0,0,0.4); z-index: 10;}
        .all-in-badge { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%) rotate(-10deg); background: #ef4444; color: white; padding: 5px 15px; border-radius: 5px; font-weight: 900; font-size: 16px; border: 2px solid white; z-index: 20; box-shadow: 0 5px 15px rgba(0,0,0,0.5); text-transform: uppercase; letter-spacing: 2px; }

        .board-container { display: flex; flex-direction: column; gap: 10px; margin-bottom: 15px; }
        .board { display: flex; gap: 65px; justify-content: center; min-height: 85px; position: relative;}
        .pot-container { background: rgba(0,0,0,0.5); backdrop-filter: blur(5px); padding: 8px 30px; border-radius: 30px; text-align: center; border: 1px solid rgba(255,255,255,0.05); box-shadow: 0 10px 20px rgba(0,0,0,0.5); z-index: 2;}
        .pot-title { color: #9ca3af; font-size: 11px; text-transform: uppercase; letter-spacing: 2px; font-weight: 600; margin-bottom: 2px;}
        .pot-amount { color: #4ade80; font-size: 28px; font-weight: 800; text-shadow: 0 0 10px rgba(74,222,128,0.3); }

        .action-bar-container { display: flex; gap: 20px; background: rgba(15, 15, 25, 0.95); backdrop-filter: blur(10px); padding: 15px 25px; border-radius: 20px; border: 1px solid rgba(255,255,255,0.15); box-shadow: 0 15px 30px rgba(0,0,0,0.8); align-items: center; z-index: 50;}
        .base-actions { display: flex; gap: 10px; }
        .raise-controls { display: flex; flex-direction: column; gap: 12px; border-left: 2px solid rgba(255,255,255,0.1); padding-left: 20px; width: 320px; }
        
        .quick-bet-row { display: flex; gap: 8px; justify-content: space-between; }
        .quick-btn { flex: 1; background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.2); color: white; border-radius: 6px; padding: 6px 0; cursor: pointer; font-size: 12px; font-weight: 800; transition: 0.2s;}
        .quick-btn:hover { background: rgba(255,255,255,0.25); border-color: rgba(255,255,255,0.5); }
        .quick-btn:active { background: #3b82f6; border-color: #3b82f6; transform: scale(0.95);}
        
        .slider-wrapper { display: flex; align-items: center; gap: 15px; }
        input[type=range] { -webkit-appearance: none; width: 100%; background: transparent; cursor: pointer; }
        input[type=range]::-webkit-slider-runnable-track { width: 100%; height: 6px; background: rgba(255,255,255,0.2); border-radius: 4px; }
        input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; height: 18px; width: 18px; border-radius: 50%; background: #3b82f6; margin-top: -6px; box-shadow: 0 0 10px rgba(59, 130, 246, 0.8); transition: transform 0.1s; }
        input[type=range]:active::-webkit-slider-thumb { transform: scale(1.3); }

        .btn { padding: 16px 36px; font-size: 16px; font-weight: 800; color: white; border: none; border-radius: 10px; cursor: pointer; text-transform: uppercase; letter-spacing: 1px; transition: all 0.1s; position: relative; top: 0; }
        .btn:active { top: 4px; box-shadow: none !important; }
        .btn-fold { background: #ef4444; box-shadow: 0 6px 0 #991b1b; }
        .btn-fold:hover { background: #f87171; }
        .btn-check { background: #10b981; box-shadow: 0 6px 0 #047857; min-width: 140px; }
        .btn-check:hover { background: #34d399; }
        .btn-raise-action { background: #3b82f6; box-shadow: 0 6px 0 #1d4ed8; width: 100%; padding: 12px 24px; border-radius: 8px; font-weight: 800; color: white; border: none; cursor: pointer; text-transform: uppercase; transition: 0.1s; position: relative; top: 0;}
        .btn-raise-action:hover { background: #60a5fa; }
        .btn-raise-action:active { top: 4px; box-shadow: none !important; }

        .status-banner { position: absolute; top: 35%; left: 50%; transform: translate(-50%, -50%); background: linear-gradient(135deg, #fbbf24 0%, #d97706 100%); border: 2px solid #fff; color: #000; padding: 25px 50px; border-radius: 16px; text-align: center; z-index: 100; font-size: 26px; font-weight: 900; box-shadow: 0 20px 50px rgba(0,0,0,0.8); animation: dropIn 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards; }
        
        .bomb-pot-announce { position: absolute; top: 15%; left: 50%; transform: translate(-50%, -50%); background: #000; color: #fbbf24; border: 2px solid #fbbf24; padding: 10px 30px; border-radius: 30px; font-weight: 900; letter-spacing: 2px; z-index: 100; box-shadow: 0 0 30px rgba(251, 191, 36, 0.6); animation: dropIn 0.5s ease; }

        .ledger-table { width: 100%; border-collapse: collapse; margin-top: 15px;}
        .ledger-table th { padding: 10px; border-bottom: 2px solid #444; color: #aaa; text-align: left;}
        .ledger-table td { padding: 12px 10px; border-bottom: 1px solid #333; font-weight: bold;}

        @keyframes dealIn { 0% { transform: translateY(-40px) scale(0.8); opacity: 0; } 100% { opacity: 1; } }
        @keyframes dropIn { 0% { transform: translate(-50%, -100%); opacity: 0; } 100% { transform: translate(-50%, -50%); opacity: 1; } }
        @keyframes pulseAlert { 0% { transform: scale(1); opacity: 1; } 50% { transform: scale(1.05); opacity: 0.8; } 100% { transform: scale(1); opacity: 1; } }
        .deal-anim { animation: dealIn 0.3s cubic-bezier(0.34, 1.56, 0.64, 1) forwards; }
      `}</style>

      {/* --- MODALS --- */}
      {showLedger && (
         <div className="modal-overlay">
             <div className="modal-content" style={{width: 600}}>
                 <h2 className="modal-title">Session PnL Ledger</h2>
                 <table className="ledger-table">
                     <thead>
                         <tr><th>Player</th><th>Total Buy-In</th><th>Current Worth</th><th>Net Profit</th></tr>
                     </thead>
                     <tbody>
                         {Object.keys(gameState.ledger).map(name => {
                             const l = gameState.ledger[name];
                             const activeSeat = gameState.seats.find(s => s && s.nickname === name);
                             const currentWorth = l.cashOut + (activeSeat ? activeSeat.chips : 0);
                             const netProfit = currentWorth - l.buyIn;
                             const color = netProfit > 0 ? '#4ade80' : netProfit < 0 ? '#ef4444' : '#fff';
                             
                             return (
                                 <tr key={name}>
                                     <td>{name}</td>
                                     <td>{formatMoney(l.buyIn)}</td>
                                     <td>{formatMoney(currentWorth)}</td>
                                     <td style={{color}}>{netProfit > 0 ? '+' : ''}{formatMoney(netProfit)}</td>
                                 </tr>
                             )
                         })}
                     </tbody>
                 </table>
                 <button className="btn btn-fold" style={{marginTop: 20, width: '100%'}} onClick={() => setShowLedger(false)}>Close Ledger</button>
             </div>
         </div>
      )}

      {pendingSeat !== null && (
        <div className="modal-overlay">
            <div className="modal-content">
                <h2 className="modal-title">Table Buy-In</h2>
                <div className="setting-row">
                    <span className="setting-label">Limits:</span>
                    <span style={{color: "gold"}}>{formatMoney(gameState.settings.minBuyIn)} - {formatMoney(gameState.settings.maxBuyIn)}</span>
                </div>
                <input 
                    type="range" min={gameState.settings.minBuyIn} max={gameState.settings.maxBuyIn} 
                    step={gameState.settings.formatAsCents ? 100 : 10} value={buyInAmount}
                    onChange={(e) => setBuyInAmount(Number(e.target.value))} style={{marginBottom: 20}}
                />
                <div style={{fontSize: 32, fontWeight: 800, color: "#4ade80", marginBottom: 20}}>
                    {formatMoney(buyInAmount)}
                </div>
                <div style={{display: "flex", gap: 10}}>
                    <button className="btn btn-fold" style={{flex: 1}} onClick={() => setPendingSeat(null)}>Cancel</button>
                    <button className="btn btn-check" style={{flex: 1}} onClick={confirmSit}>Sit Down</button>
                </div>
            </div>
        </div>
      )}

      {showSettings && (
        <div className="modal-overlay">
            <div className="modal-content">
                <h2 className="modal-title">Table Settings</h2>
                <div className="setting-section">
                    <div className="setting-section-title">Standard Rules</div>
                    <div className="setting-row">
                        <span className="setting-label">Small Blind</span>
                        <input className="modal-input" type="number" value={localSettings.sbAmount} onChange={(e) => setLocalSettings({...localSettings, sbAmount: Number(e.target.value)})} />
                    </div>
                    <div className="setting-row">
                        <span className="setting-label">Big Blind</span>
                        <input className="modal-input" type="number" value={localSettings.bbAmount} onChange={(e) => setLocalSettings({...localSettings, bbAmount: Number(e.target.value)})} />
                    </div>
                    <div className="setting-row">
                        <span className="setting-label">Format Chips as Cents</span>
                        <input type="checkbox" className="modal-checkbox" checked={localSettings.formatAsCents} onChange={(e) => setLocalSettings({...localSettings, formatAsCents: e.target.checked})} />
                    </div>
                </div>
                <div className="setting-section">
                    <div className="setting-section-title">Bomb Pot Configuration</div>
                    <div className="setting-row">
                        <span className="setting-label">Mode</span>
                        <select className="modal-select" value={localSettings.bombPotMode} onChange={(e) => setLocalSettings({...localSettings, bombPotMode: e.target.value})}>
                            <option value="holdem">Hold'em (Single Board)</option>
                            <option value="plo">PLO (Double Board)</option>
                        </select>
                    </div>
                    <div className="setting-row">
                        <span className="setting-label">Ante Multiplier (x BB)</span>
                        <input className="modal-input" type="number" value={localSettings.bombPotAnte} onChange={(e) => setLocalSettings({...localSettings, bombPotAnte: Number(e.target.value)})} />
                    </div>
                    <div className="setting-section-title" style={{marginTop: 15}}>Auto-Triggers</div>
                    <div className="setting-row">
                        <span className="setting-label">7-2 Offsuit Wins Showdown</span>
                        <input type="checkbox" className="modal-checkbox" checked={localSettings.trigger27} onChange={(e) => setLocalSettings({...localSettings, trigger27: e.target.checked})} />
                    </div>
                    <div className="setting-row">
                        <span className="setting-label">Monotone Flop Dealt</span>
                        <input type="checkbox" className="modal-checkbox" checked={localSettings.triggerMonotone} onChange={(e) => setLocalSettings({...localSettings, triggerMonotone: e.target.checked})} />
                    </div>
                    <div className="setting-row">
                        <span className="setting-label">Orbital (0 = off, 1 = every orbit)</span>
                        <input className="modal-input" type="number" value={localSettings.triggerOrbit} onChange={(e) => setLocalSettings({...localSettings, triggerOrbit: Number(e.target.value)})} />
                    </div>
                </div>
                <div style={{display: "flex", gap: 10, marginTop: 20}}>
                    <button className="btn btn-fold" style={{flex: 1, padding: "10px"}} onClick={() => setShowSettings(false)}>Cancel</button>
                    <button className="btn btn-raise" style={{flex: 1, padding: "10px", background: "#f59e0b", boxShadow: "0 6px 0 #b45309"}} onClick={forceBombPot}>Force Next Hand</button>
                    <button className="btn btn-check" style={{flex: 1, padding: "10px"}} onClick={saveSettings}>Save</button>
                </div>
            </div>
        </div>
      )}

      {/* HEADER CONTROLS */}
      <div style={{ width: "100%", padding: "0 40px", display: "flex", justifyContent: "space-between", alignItems: "center", zIndex: 10, boxSizing: "border-box" }}>
        <div style={{display: 'flex', gap: 15}}>
            <button onClick={() => setShowLedger(true)} style={{background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", color: "white", padding: "8px 16px", borderRadius: "8px", cursor: "pointer", fontWeight: "bold"}}>
                📊 Ledger
            </button>
            <button onClick={() => setShowSettings(true)} style={{background: "rgba(255,255,255,0.1)", border: "1px solid rgba(255,255,255,0.2)", color: "white", padding: "8px 16px", borderRadius: "8px", cursor: "pointer", fontWeight: "bold"}}>
                ⚙️ Table Settings
            </button>
        </div>

        <h2 style={{ color: gameState.isBombPot ? "#fbbf24" : "#9ca3af", margin: 0, textTransform: "uppercase", letterSpacing: "3px", fontSize: "14px", fontWeight: 800 }}>
          {gameState.phase === 'waiting' ? 'Lobby' : gameState.isBombPot ? `💣 BOMB POT: ${gameState.phase} 💣` : `Phase: ${gameState.phase}`}
        </h2>
        <div style={{width: "120px"}}></div>
      </div>

      {gameState.bombPotAnnounce && (
          <div className="bomb-pot-announce">{gameState.bombPotAnnounce}</div>
      )}

      {isShowdown && (
        <div className="status-banner">
          <div style={{ filter: "drop-shadow(0 2px 4px rgba(0,0,0,0.3))" }}>{gameState.handResult}</div>
        </div>
      )}

      {/* THE VIRTUAL TABLE */}
      <div className="table-container">
        <div className="poker-table">
          <div className="board-container">
              <div className="board">
                {gameState.communityCards.map((card, idx) => (
                    <div key={`b1-${idx}`} style={{position: 'absolute', left: `${idx * 70 - 140}px`}}>
                        <PlayingCard card={card} />
                    </div>
                ))}
              </div>
              {gameState.communityCards2.length > 0 && (
                <div className="board" style={{marginTop: 15}}>
                    {gameState.communityCards2.map((card, idx) => (
                        <div key={`b2-${idx}`} style={{position: 'absolute', left: `${idx * 70 - 140}px`}}>
                           <PlayingCard card={card} />
                        </div>
                    ))}
                </div>
              )}
          </div>

          <div className="pot-container" style={{marginTop: 50}}>
            <div className="pot-title">Total Pot</div>
            <div className="pot-amount">{formatMoney(gameState.pot)}</div>
          </div>
        </div>

        {/* 6 SEATS LOOP */}
        {[0, 1, 2, 3, 4, 5].map((seatIndex) => {
          const pos = getSeatPosition(seatIndex);
          const player = gameState.seats[seatIndex];

          const isWinnerThisHand = isShowdown && gameState.winners?.includes(seatIndex);
          const isLoserThisHand = isShowdown && !isWinnerThisHand && player;

          return (
            <div key={seatIndex} className={`seat-wrapper ${isWinnerThisHand ? 'is-winner' : ''} ${isLoserThisHand ? 'is-loser' : ''}`} style={{ left: pos.left, top: pos.top }}>
              {!player ? (
                <div className={`empty-seat ${isShowdown ? 'is-loser' : ''}`} onClick={() => initiateSit(seatIndex)} style={{ cursor: amISitting ? 'default' : 'pointer', opacity: amISitting ? 0.3 : 1 }}>
                  {amISitting ? "" : "SIT"}
                </div>
              ) : (
                <>
                  <div style={{ position: "relative", width: "60px", height: "85px", marginBottom: "15px", zIndex: 1 }}>
                    {player.inHand && !player.isFolded && player.hand.length > 0 && (
                      (player.id === myId || isShowdown || gameState.phase === "all-in") ? 
                        player.hand.map((card, idx) => <PlayingCard key={idx} index={idx} totalCards={player.hand.length} card={card} />) : 
                        player.hand.map((k, idx) => <PlayingCard key={idx} index={idx} totalCards={player.hand.length} hidden={true} />)
                    )}
                  </div>

                  <div className={`player-info ${gameState.turnSeat === seatIndex ? 'active-turn' : ''} ${player.isFolded ? 'folded' : ''}`}>
                    {player.role.includes('D') && <div className="dealer-button">D</div>}
                    {player.role.includes('SB') && <div className="role-badge">SB</div>}
                    {player.role.includes('BB') && <div className="role-badge">BB</div>}

                    {player.chips === 0 && !player.isFolded && player.inHand && ( <div className="all-in-badge">ALL IN</div> )}

                    {player.currentBet > 0 && <div className="player-bet"> <span style={{color: '#fbbf24'}}>♦</span> {formatMoney(player.currentBet)} </div>}

                    <div className="player-name">{player.name}</div>
                    <div className="player-chips">💰 {formatMoney(player.chips)}</div>
                    
                    {player.isFolded && <div style={{color: '#ef4444', fontSize: 11, marginTop: 6, fontWeight: 800, letterSpacing: '1px'}}>FOLDED</div>}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* FOOTER ACTION BAR */}
      <div style={{ height: "130px", display: "flex", alignItems: "center", zIndex: 10 }}>
        {!amISitting ? (
          <h2 style={{ color: "rgba(255,255,255,0.5)", fontWeight: 400 }}>Select an empty seat to join.</h2>
        ) : gameState.phase === "all-in" ? (
          <h2 style={{ color: "#ef4444", fontWeight: 900, textTransform: "uppercase", letterSpacing: "3px", animation: "pulseAlert 1s infinite", filter: "drop-shadow(0 0 10px rgba(239, 68, 68, 0.6))" }}>
            🔥 ALL IN SHOWDOWN 🔥
          </h2>
        ) : isMyTurn && !isShowdown && myPlayer?.chips > 0 ? (
          <div className="action-bar-container">
            <div className="base-actions">
               <button className="btn btn-fold" onClick={() => handleAction("fold")}>Fold</button>
               {amountToCall === 0 ? (
                 <button className="btn btn-check" onClick={() => handleAction("check")}>Check</button>
               ) : (
                 <button className="btn btn-check" onClick={() => handleAction("call")}>Call {formatMoney(amountToCall)}</button>
               )}
            </div>
            {canRaise && (
              <div className="raise-controls">
                <div className="quick-bet-row">
                   <button className="quick-btn" onClick={() => setSliderValue(currentBetToMatch === 0 ? bbAmount * 2 : currentBetToMatch * 2)}>2x</button>
                   <button className="quick-btn" onClick={() => setSliderValue(currentBetToMatch === 0 ? bbAmount * 3 : currentBetToMatch * 3)}>3x</button>
                   <button className="quick-btn" onClick={() => setSliderValue(gameState.pot + amountToCall + currentBetToMatch)}>POT</button>
                   <button className="quick-btn" onClick={() => setSliderValue(maxRaise)}>MAX</button>
                </div>
                {maxRaise > minRaise && (
                  <div className="slider-wrapper">
                    <input type="range" min={minRaise} max={maxRaise} step={gameState.settings.formatAsCents ? 100 : 5} value={actualRaise} onChange={(e) => setSliderValue(Number(e.target.value))} />
                  </div>
                )}
                <button className="btn-raise-action" onClick={() => handleAction("raise", actualRaise)}> Raise to {formatMoney(actualRaise)} </button>
              </div>
            )}
          </div>
        ) : (
          <h3 style={{ color: "rgba(255,255,255,0.4)", fontWeight: 600 }}>
             {gameState.phase === 'waiting' ? gameState.handResult : isShowdown ? "Hand concluded." : myPlayer?.chips === 0 ? "You are All-In." : "Waiting for other players..."}
          </h3>
        )}
      </div>
    </div>
  );
}

export default App;
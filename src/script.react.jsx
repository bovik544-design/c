import React, { useState, useEffect } from 'react';
import { initializeApp } from "firebase/app";
import { getFirestore, doc, collection, setDoc, updateDoc, onSnapshot } from "firebase/firestore";

// 1. Firebase Configuration & Instance Initialization
const firebaseConfig = {
    apiKey: "AIzaSyCWewRvhTke1hhtPAxc9e2MQMvhwLULiXY",
    authDomain: "badhobingo.firebaseapp.com",
    projectId: "badhobingo",
    storageBucket: "badhobingo.firebasestorage.app",
    messagingSenderId: "685784659062",
    appId: "1:685784659062:web:003f6c8ed5858ebe319b57",
    measurementId: "G-VDRTY08FJE"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

const ADMIN_SECRET_PASSPHRASE = "BadhoSecret2026";
const LOTTERY_ID = "active_lottery";

export default function App() {
  // Navigation & Auth States
  const [isAdminMode, setIsAdminMode] = useState(false);
  const [isAdminAuthenticated, setIsAdminAuthenticated] = useState(false);

  // Database States
  const [lottery, setLottery] = useState({
    title: "Hanga ammaatti carraan hin banamne",
    description: "Ibsi carraa dhiyeenyatti ni argama.",
    status: "idle",
    videoUrl: "",
    winners: []
  });
  const [tickets, setTickets] = useState([]);
  const [pendingTickets, setPendingTickets] = useState([]);

  // Form Inputs
  const [formTitle, setFormTitle] = useState("");
  const [formDesc, setFormDesc] = useState("");
  const [formMaxNum, setFormMaxNum] = useState("");
  const [videoInput, setVideoInput] = useState("");
  const [winnerInput, setWinnerInput] = useState("");
  const [txRefInput, setTxRefInput] = useState("");

  // Modal State
  const [selectedTicketNum, setSelectedTicketNum] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Sync with Firestore in real-time
  useEffect(() => {
    const unsubLottery = onSnapshot(doc(db, "lotteries", LOTTERY_ID), (docSnap) => {
      if (docSnap.exists()) {
        setLottery(docSnap.data());
      }
    });

    const unsubTickets = onSnapshot(collection(db, `lotteries/${LOTTERY_ID}/tickets`), (snapshot) => {
      const ticketsList = [];
      const pendingList = [];
      
      snapshot.forEach((doc) => {
        const data = doc.data();
        const ticketItem = { id: doc.id, ...data };
        ticketsList.push(ticketItem);
        
        if (data.status === "Gaafachaa jira") {
          pendingList.push(ticketItem);
        }
      });

      ticketsList.sort((a, b) => Number(a.id) - Number(b.id));
      setTickets(ticketsList);
      setPendingTickets(pendingList);

      const total = ticketsList.length;
      const taken = ticketsList.filter(t => t.status === "Qabameera").length;
      if (total > 0 && taken === total && lottery.status === "active") {
        updateDoc(doc(db, "lotteries", LOTTERY_ID), { 
          status: "completed",
          adminKey: ADMIN_SECRET_PASSPHRASE
        });
      }
    });

    return () => {
      unsubLottery();
      unsubTickets();
    };
  }, [lottery.status]);

  // Auth View Toggle Gateway
  const handleViewSwitch = (targetMode) => {
    if (targetMode === 'admin' && !isAdminAuthenticated) {
      const passwordInput = prompt("Maaloo furee seensa Admin galchi (Please enter Admin Password):");
      if (passwordInput === ADMIN_SECRET_PASSPHRASE) {
        setIsAdminAuthenticated(true);
        setIsAdminMode(true);
      } else {
        alert("Fureen seensa sirrii miti! (Incorrect Password!)");
      }
    } else {
      setIsAdminMode(targetMode === 'admin');
    }
  };

  // Admin action: Generate a new lottery batch
  const handleCreateLottery = async (e) => {
    e.preventDefault();
    const maxNum = parseInt(formMaxNum);
    if (!formTitle || !formDesc || !maxNum) return;

    try {
      await setDoc(doc(db, "lotteries", LOTTERY_ID), {
        title: formTitle,
        description: formDesc,
        totalNumbers: maxNum,
        status: "active",
        winners: [],
        videoUrl: "",
        adminKey: ADMIN_SECRET_PASSPHRASE
      });

      for (let i = 1; i <= maxNum; i++) {
        await setDoc(doc(db, `lotteries/${LOTTERY_ID}/tickets`, String(i)), {
          status: "Qabadhu",
          userId: null,
          txReference: "",
          adminKey: ADMIN_SECRET_PASSPHRASE
        });
      }
      alert("Carraan Haaraya Maxxanfameera!");
      setIsAdminMode(false);
    } catch (err) {
      console.error(err);
      alert("Error setting up backend structures: " + err.message);
    }
  };

  // User action: Request a ticket slot
  const handleOpenModal = (num) => {
    setSelectedTicketNum(num);
    setIsModalOpen(true);
  };

  const handleSubmitPayment = async () => {
    if (!txRefInput.trim()) {
      alert("Maaloo Lakk. Dabarsaa (Transaction Reference Number) galchi!");
      return;
    }

    try {
      // Regular users don't send an adminKey; rules handle status = "Gaafachaa jira"
      await updateDoc(doc(db, `lotteries/${LOTTERY_ID}/tickets`, String(selectedTicketNum)), {
        status: "Gaafachaa jira",
        txReference: txRefInput.trim(),
        updatedAt: new Date()
      });
      alert("Kaffaltiin keessan dhiyaateera. Hanga admin mirkaneessutti eegaa!");
      setIsModalOpen(false);
      setTxRefInput("");
    } catch (err) {
      console.error(err);
      alert("Submission error: " + err.message);
    }
  };

  // Admin action: Verify Pending Claims (Patched to include adminKey)
  const handleVerifyTicket = async (ticketId, isApproved) => {
    const ticketRef = doc(db, `lotteries/${LOTTERY_ID}/tickets`, String(ticketId));
    try {
      if (isApproved) {
        await updateDoc(ticketRef, { 
          status: "Qabameera",
          adminKey: ADMIN_SECRET_PASSPHRASE 
        });
      } else {
        await updateDoc(ticketRef, {
          status: "Qabadhu",
          txReference: "",
          adminKey: ADMIN_SECRET_PASSPHRASE 
        });
      }
      alert("Mirkaneessi xumurameera!");
    } catch (err) {
      console.error(err);
      alert("Mirkaneessuun hin danda'amne: " + err.message);
    }
  };

  // Admin action: Link drawn clip (Patched to include adminKey)
  const handleUpdateVideo = async () => {
    try {
      await updateDoc(doc(db, "lotteries", LOTTERY_ID), { 
        videoUrl: videoInput,
        adminKey: ADMIN_SECRET_PASSPHRASE
      });
      alert("Viidiyoon Maxxanfameera!");
      setVideoInput("");
    } catch (e) { 
      console.error(e);
      alert("Database error: " + e.message);
    }
  };

  // Admin action: Append game winner string (Patched to include adminKey)
  const handleAddWinner = async () => {
    if (!winnerInput.trim()) return;
    try {
      const updatedWinners = [...(lottery.winners || []), winnerInput];
      await updateDoc(doc(db, "lotteries", LOTTERY_ID), {
        winners: updatedWinners,
        status: "drawn",
        adminKey: ADMIN_SECRET_PASSPHRASE
      });
      setWinnerInput("");
      alert("Mo'ataa galmeeffameera!");
    } catch (e) { 
      console.error(e);
      alert("Database error: " + e.message);
    }
  };

  return (
    <div style={{ backgroundColor: '#0f172a', color: '#f8fafc', minHeight: '100vh', padding: '1.5rem', fontFamily: 'sans-serif' }}>
      
      {/* Header element */}
      <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #334155', paddingBottom: '1rem', marginBottom: '1.5rem' }}>
        <div>
          <h1 style={{ color: '#f59e0b', fontSize: '1.875rem', fontWeight: 'bold', margin: 0 }}>BADHO BINGO 🔥</h1>
          <p style={{ color: '#94a3b8', fontSize: '0.75rem', margin: '0.25rem 0 0 0' }}>Milkaa'ina Keessan Carraan Mirkaneessa!</p>
        </div>
        <div>
          {isAdminMode ? (
            <button onClick={() => handleViewSwitch('user')} style={{ backgroundColor: '#d97706', color: '#fff', border: 'none', padding: '0.5rem 1rem', borderRadius: '0.25rem', fontWeight: 'bold', cursor: 'pointer' }}>User View</button>
          ) : (
            <button onClick={() => handleViewSwitch('admin')} style={{ backgroundColor: '#334155', color: '#fff', border: 'none', padding: '0.5rem 1rem', borderRadius: '0.25rem', fontWeight: 'bold', cursor: 'pointer' }}>Admin Panel</button>
          )}
        </div>
      </header>

      <main>
        {/* ================= ADMIN INTERFACE ================= */}
        {isAdminMode && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div style={{ backgroundColor: '#1e293b', padding: '1.5rem', borderRadius: '0.75rem', border: '1px solid #334155' }}>
              <h2 style={{ fontSize: '1.25rem', color: '#e2e8f0', marginTop: 0, marginBottom: '1rem' }}>Uummata Carraa Haaraya (Create New Lottery)</h2>
              <form onSubmit={handleCreateLottery} style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.875rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Mata Duree (Title)</label>
                  <input type="text" value={formTitle} onChange={(e) => setFormTitle(e.target.value)} style={{ width: '100%', backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '0.25rem', padding: '0.5rem', color: '#fff', boxSizing: 'border-box' }} required />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.875rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Ibsa Carraa (Description)</label>
                  <textarea rows="3" value={formDesc} onChange={(e) => setFormDesc(e.target.value)} style={{ width: '100%', backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '0.25rem', padding: '0.5rem', color: '#fff', boxSizing: 'border-box' }} required></textarea>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.875rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Baay'ina Lakkoofsotaa (Total Numbers)</label>
                  <input type="number" min="1" value={formMaxNum} onChange={(e) => setFormMaxNum(e.target.value)} style={{ width: '100%', backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '0.25rem', padding: '0.5rem', color: '#fff', boxSizing: 'border-box' }} required />
                </div>
                <button type="submit" style={{ backgroundColor: '#059669', color: '#fff', border: 'none', padding: '0.75rem', borderRadius: '0.25rem', fontWeight: 'bold', cursor: 'pointer' }}>Maxxansi / Post Lottery</button>
              </form>
            </div>

            <div style={{ backgroundColor: '#1e293b', padding: '1.5rem', borderRadius: '0.75rem', border: '1px solid #334155' }}>
              <h2 style={{ fontSize: '1.25rem', color: '#f59e0b', marginTop: 0, marginBottom: '1rem' }}>Mirkaneessa Kaffaltii (Pending Approvals)</h2>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                {pendingTickets.length === 0 ? (
                  <p style={{ color: '#94a3b8', fontSize: '0.875rem', margin: 0 }}>Kaffaltiin eegamaa jiru hin jiru...</p>
                ) : (
                  pendingTickets.map(ticket => (
                    <div key={ticket.id} style={{ backgroundColor: '#0f172a', padding: '1rem', borderRadius: '0.25rem', border: '1px solid rgba(245,158,11,0.3)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <p style={{ color: '#f59e0b', fontWeight: 'bold', margin: 0 }}>Lakkoofsa Carraa: {ticket.id}</p>
                        <p style={{ fontSize: '0.875rem', margin: '0.25rem 0 0 0' }}>Ref No: <span style={{ fontFamily: 'monospace', backgroundColor: '#1e293b', padding: '0.125rem 0.25rem', borderRadius: '0.25rem' }}>{ticket.txReference}</span></p>
                      </div>
                      <div style={{ display: 'flex', gap: '0.5rem' }}>
                        <button onClick={() => handleVerifyTicket(ticket.id, true)} style={{ backgroundColor: '#059669', color: '#fff', border: 'none', padding: '0.375rem 0.75rem', borderRadius: '0.25rem', fontSize: '0.75rem', fontWeight: 'bold', cursor: 'pointer' }}>Mirkaneessi</button>
                        <button onClick={() => handleVerifyTicket(ticket.id, false)} style={{ backgroundColor: '#e11d48', color: '#fff', border: 'none', padding: '0.375rem 0.75rem', borderRadius: '0.25rem', fontSize: '0.75rem', fontWeight: 'bold', cursor: 'pointer' }}>Kansali</button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div style={{ backgroundColor: '#1e293b', padding: '1.5rem', borderRadius: '0.75rem', border: '1px solid #334155', display:'flex', flexDirection:'column', gap:'1rem' }}>
              <h2 style={{ fontSize: '1.25rem', color: '#ef4444', margin: 0 }}>Goolaba Fi Bu'aa Carraa (Draw Center)</h2>
              <div>
                <label style={{ display:'block', fontSize:'0.875rem', color:'#94a3b8', marginBottom:'0.25rem' }}>Upload Draw/Prize Video Link</label>
                <input type="url" placeholder="https://youtube.com/embed/..." value={videoInput} onChange={(e) => setVideoInput(e.target.value)} style={{ width: '100%', backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '0.25rem', padding: '0.5rem', color: '#fff', marginBottom:'0.5rem', boxSizing:'border-box' }} />
                <button onClick={handleUpdateVideo} style={{ backgroundColor:'#2563eb', color:'#fff', border:'none', padding:'0.5rem 1rem', borderRadius:'0.25rem', fontWeight:'bold', cursor:'pointer' }}>Viidiyoo Maxxansi</button>
              </div>
              <hr style={{ border:'none', borderTop:'1px solid #334155' }} />
              <div>
                <label style={{ display:'block', fontSize:'0.875rem', color:'#94a3b8', marginBottom:'0.25rem' }}>Announce Winners</label>
                <input type="text" placeholder="Fkn: Lakk 24 - Caalaa Tolasaa" value={winnerInput} onChange={(e) => setWinnerInput(e.target.value)} style={{ width: '100%', backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '0.25rem', padding: '0.5rem', color: '#fff', marginBottom:'0.5rem', boxSizing:'border-box' }} />
                <button onClick={handleAddWinner} style={{ backgroundColor:'#f59e0b', color:'#0f172a', border:'none', padding:'0.5rem 1rem', borderRadius:'0.25rem', fontWeight:'bold', cursor:'pointer' }}>Mo'ataa galmeessi</button>
              </div>
            </div>
          </div>
        )}

        {/* ================= USER INTERFACE ================= */}
        {!isAdminMode && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
            <div style={{ background: 'linear-gradient(to right, #1e293b, #0f172a)', padding: '1.5rem', borderRadius: '0.75rem', border: '1px solid rgba(245,158,11,0.3)' }}>
              <h2 style={{ fontSize: '1.5rem', fontWeight: 'bold', margin: 0 }}>{lottery.title}</h2>
              <p style={{ color: '#94a3b8', fontSize: '0.875rem', margin: '0.5rem 0 0 0' }}>{lottery.description}</p>
              
              {lottery.status === 'completed' && (
                <div style={{ marginTop: '1rem', padding: '0.75rem', backgroundColor: '#f59e0b', color: '#0f172a', borderRadius: '0.25rem', fontWeight: 'bold', fontSize: '0.875rem' }}>
                  🚨 Carraan hundi qabameera! Hangaa carraan harkaani baafamutti eegaa.
                </div>
              )}
              {lottery.status === 'drawn' && (
                <div style={{ marginTop: '1rem', padding: '0.75rem', backgroundColor: '#059669', color: '#fff', borderRadius: '0.25rem', fontWeight: 'bold', fontSize: '0.875rem' }}>
                  🎉 Carraan ba'eera! Mo'attonni identifies ta'aniiru.
                </div>
              )}
            </div>

            {lottery.videoUrl && (
              <div style={{ backgroundColor: '#1e293b', padding: '1rem', borderRadius: '0.75rem', border: '1px solid #334155' }}>
                <h3 style={{ fontSize: '0.875rem', fontWeight: 'bold', color: '#94a3b8', marginTop: 0, marginBottom: '0.5rem' }}>🎬 Viidiyoo Carraa / Sagantaa Jaraa</h3>
                <div style={{ position: 'relative', paddingBottom: '56.25%', height: 0, overflow: 'hidden', maxWidth: '100%', backgroundColor: '#000', borderRadius: '0.25rem' }}>
                  <iframe src={lottery.videoUrl} title="Draw Video" frameBorder="0" allowFullScreen style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%' }}></iframe>
                </div>
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(60px, 1fr))', gap: '0.75rem' }}>
              {tickets.map(ticket => {
                let bg = '#059669';
                let cursor = 'pointer';
                let action = () => handleOpenModal(ticket.id);

                if (ticket.status === "Gaafachaa jira") {
                  bg = '#d97706';
                  cursor = 'not-allowed';
                  action = null;
                } else if (ticket.status === "Qabameera") {
                  bg = '#e11d48';
                  cursor = 'not-allowed';
                  action = null;
                }

                return (
                  <button key={ticket.id} onClick={action} style={{ backgroundColor: bg, color: '#fff', border: 'none', padding: '1rem 0.5rem', fontWeight: 'bold', textAlign: 'center', borderRadius: '0.5rem', cursor: cursor, transition: 'transform 0.1s' }}>
                    {ticket.id}
                  </button>
                );
              })}
            </div>

            {lottery.winners && lottery.winners.length > 0 && (
              <div style={{ backgroundColor: '#1e293b', padding: '1.5rem', borderRadius: '0.75rem', border: '1px solid #059669' }}>
                <h2 style={{ fontSize: '1.25rem', color: '#34d399', marginTop: 0, marginBottom: '0.75rem' }}>🎉 Kanneen Mo'atan (Winners List)</h2>
                <ul style={{ paddingLeft: '1.25rem', margin: 0, color: '#e2e8f0', lineHeight: '1.6' }}>
                  {lottery.winners.map((winner, idx) => (
                    <li key={idx}>{winner}</li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </main>

      {/* ================= TRANSACTION DIALOG MODAL ================= */}
      {isModalOpen && (
        <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1rem', zIndex: 50 }}>
          <div style={{ backgroundColor: '#0f172a', border: '1px solid #334155', borderRadius: '0.75rem', maxWidth: '400px', width: '100%', padding: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem', margin: 'auto' }}>
            <h3 style={{ color: '#f59e0b', margin: 0, fontSize: '1.125rem' }}>Mirkaneessa Kaffaltii — Lakkoofsa {selectedTicketNum}</h3>
            
            <div style={{ backgroundColor: '#1e293b', padding: '1rem', borderRadius: '0.25rem', border: '1px solid #334155', fontSize: '0.875rem' }}>
              <p style={{ margin: '0 0 0.5rem 0' }}>🏦 <strong>CBE:</strong> <span style={{ color: '#f59e0b', fontFamily: 'monospace' }}>1000567035658</span></p>
              <p style={{ margin: 0 }}>📱 <strong>Telebirr:</strong> <span style={{ color: '#f59e0b', fontFamily: 'monospace' }}>0942979347</span></p>
            </div>
            
            <div style={{ borderLeft: '4px solid #f59e0b', backgroundColor: 'rgba(245,158,11,0.1)', padding: '0.75rem', borderRadius: '0.25rem', fontSize: '0.75rem', color: '#fde047', fontStyle: 'italic' }}>
              "Qarshii amma jedhame ergiitii Lakk. Dabarsaa (Transaction Ref No.) as galchi"
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '0.75rem', color: '#94a3b8', marginBottom: '0.25rem' }}>Lakkoofsa Resiitii / Transaction No.</label>
              <input type="text" value={txRefInput} onChange={(e) => setTxRefInput(e.target.value)} placeholder="Fkn: FT26XXXXXXXX" style={{ width: '100%', backgroundColor: '#1e293b', border: '1px solid #334155', borderRadius: '0.25rem', padding: '0.5rem', color: '#fff', boxSizing: 'border-box' }} />
            </div>
            
            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button onClick={() => setIsModalOpen(false)} style={{ width: '50%', backgroundColor: '#475569', color: '#fff', border: 'none', padding: '0.5rem', borderRadius: '0.25rem', fontWeight: 'bold', cursor: 'pointer' }}>Dhiisi</button>
              <button onClick={handleSubmitPayment} style={{ width: '50%', backgroundColor: '#f59e0b', color: '#0f172a', border: 'none', padding: '0.5rem', borderRadius: '0.25rem', fontWeight: 'bold', cursor: 'pointer' }}>Ergi</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

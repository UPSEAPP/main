'use client';
// ============================================================
// Admin Review Panel — /admin
// Your daily 30-minute workflow:
// Review AI-generated MCQs → approve/edit/reject → publish
// ============================================================

import { useState, useEffect } from 'react';
import { createClient } from '@supabase/supabase-js';

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL,
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
);

export default function AdminPage() {
  const [questions, setQuestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({ total: 0, pending: 0, approved: 0, rejected: 0 });
  const [editingId, setEditingId] = useState(null);
  const [editData, setEditData] = useState({});
  const [publishing, setPublishing] = useState(false);
  const [filter, setFilter] = useState('pending');

  useEffect(() => { loadQuestions(); }, [filter]);

  async function loadQuestions() {
    setLoading(true);
    const { data } = await supabase
      .from('questions')
      .select(`*, articles(title, gs_paper, topic, relevance_score)`)
      .eq('reviewer_status', filter === 'all' ? undefined : filter)
      .order('created_at', { ascending: false })
      .limit(100);

    setQuestions(data || []);

    // Load stats
    const { data: allQ } = await supabase
      .from('questions')
      .select('reviewer_status')
      .gte('created_at', new Date().toISOString().split('T')[0]);

    const s = { total: 0, pending: 0, approved: 0, rejected: 0 };
    (allQ || []).forEach(q => { s.total++; s[q.reviewer_status]++; });
    setStats(s);
    setLoading(false);
  }

  async function updateStatus(id, status) {
    await supabase.from('questions').update({
      reviewer_status: status,
      ...(editingId === id ? editData : {})
    }).eq('id', id);
    setEditingId(null);
    setEditData({});
    setQuestions(prev => prev.filter(q => q.id !== id));
  }

  async function publishAll() {
    setPublishing(true);
    // Mark all approved questions as live by updating their article status
    const { data: approvedQ } = await supabase
      .from('questions')
      .select('article_id')
      .eq('reviewer_status', 'approved');

    const articleIds = [...new Set((approvedQ || []).map(q => q.article_id))];
    await supabase.from('articles').update({ status: 'published' }).in('id', articleIds);

    setPublishing(false);
    alert(`✅ Published! ${articleIds.length} articles and their questions are now live for students.`);
  }

  const qColor = (q) => {
    if (!q.qa_passed) return 'border-l-4 border-l-amber-400 bg-amber-50';
    return 'border-l-4 border-l-green-400 bg-white';
  };

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <div className="bg-[#1c2d22] text-white px-6 py-4 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-[#e8d5a0]">PrepDrishti Admin</h1>
          <p className="text-sm text-green-300">{new Date().toLocaleDateString('en-IN', { weekday:'long', day:'numeric', month:'long' })}</p>
        </div>
        <button
          onClick={publishAll}
          disabled={publishing || stats.approved === 0}
          className="bg-[#e8d5a0] text-[#1c2d22] px-6 py-2 rounded-lg font-semibold text-sm disabled:opacity-40"
        >
          {publishing ? 'Publishing...' : `Publish ${stats.approved} approved →`}
        </button>
      </div>

      {/* Stats bar */}
      <div className="grid grid-cols-4 gap-4 px-6 py-4">
        {[
          ['Total today', stats.total, 'bg-blue-50 text-blue-800'],
          ['Pending review', stats.pending, 'bg-amber-50 text-amber-800'],
          ['Approved', stats.approved, 'bg-green-50 text-green-800'],
          ['Rejected', stats.rejected, 'bg-red-50 text-red-800'],
        ].map(([label, val, cls]) => (
          <div key={label} className={`${cls} rounded-lg p-4 text-center`}>
            <div className="text-3xl font-bold">{val}</div>
            <div className="text-sm mt-1">{label}</div>
          </div>
        ))}
      </div>

      {/* Filter tabs */}
      <div className="flex gap-2 px-6 mb-4">
        {['pending','approved','rejected','all'].map(f => (
          <button key={f} onClick={() => setFilter(f)}
            className={`px-4 py-1.5 rounded-full text-sm font-medium ${
              filter === f ? 'bg-[#1c2d22] text-white' : 'bg-white border text-gray-600'
            }`}>
            {f.charAt(0).toUpperCase() + f.slice(1)}
          </button>
        ))}
      </div>

      {/* Questions list */}
      <div className="px-6 space-y-4 pb-20">
        {loading ? (
          <div className="text-center py-20 text-gray-400">Loading questions...</div>
        ) : questions.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            {filter === 'pending' ? '🎉 All done! No questions pending review.' : 'No questions found.'}
          </div>
        ) : questions.map(q => (
          <div key={q.id} className={`rounded-xl shadow-sm p-5 ${qColor(q)}`}>
            {/* Article info */}
            <div className="flex items-center gap-2 mb-3">
              <span className="text-xs bg-purple-100 text-purple-800 px-2 py-0.5 rounded-full font-medium">
                {q.articles?.gs_paper}
              </span>
              <span className="text-xs text-gray-500">{q.articles?.topic}</span>
              <span className="text-xs text-gray-400 ml-auto">{q.articles?.title?.substring(0,60)}...</span>
              {!q.qa_passed && (
                <span className="text-xs bg-amber-100 text-amber-800 px-2 py-0.5 rounded-full">
                  ⚠️ QA flagged
                </span>
              )}
            </div>

            {/* Question */}
            {editingId === q.id ? (
              <textarea
                className="w-full border rounded p-2 text-sm mb-3 min-h-[80px]"
                defaultValue={q.question_text}
                onChange={e => setEditData(d => ({...d, question_text: e.target.value}))}
              />
            ) : (
              <p className="font-medium text-gray-900 mb-3 leading-relaxed">{q.question_text}</p>
            )}

            {/* Options */}
            <div className="grid grid-cols-2 gap-2 mb-3">
              {['a','b','c','d'].map(opt => (
                <div key={opt}
                  className={`text-sm px-3 py-2 rounded-lg border ${
                    q.correct_option === opt
                      ? 'bg-green-100 border-green-400 text-green-800 font-medium'
                      : 'bg-gray-50 border-gray-200 text-gray-700'
                  }`}>
                  ({opt}) {q[`option_${opt}`]}
                </div>
              ))}
            </div>

            {/* Explanation */}
            <div className="bg-gray-50 rounded-lg p-3 text-sm text-gray-600 mb-3 border-l-2 border-green-400">
              <span className="font-medium text-green-700 text-xs uppercase tracking-wide">Explanation: </span>
              {q.explanation}
            </div>

            {/* QA notes */}
            {q.reviewer_note && (
              <div className="bg-amber-50 rounded-lg p-2 text-xs text-amber-700 mb-3">
                🤖 AI QA note: {q.reviewer_note}
              </div>
            )}

            {/* Action buttons */}
            <div className="flex gap-2">
              <button onClick={() => updateStatus(q.id, 'approved')}
                className="flex-1 bg-green-600 text-white py-2 rounded-lg text-sm font-medium hover:bg-green-700">
                ✓ Approve
              </button>
              {editingId === q.id ? (
                <button onClick={() => updateStatus(q.id, 'edited')}
                  className="flex-1 bg-blue-600 text-white py-2 rounded-lg text-sm font-medium">
                  Save edit
                </button>
              ) : (
                <button onClick={() => { setEditingId(q.id); setEditData({}); }}
                  className="px-4 bg-blue-50 text-blue-700 border border-blue-300 py-2 rounded-lg text-sm font-medium">
                  Edit
                </button>
              )}
              <button onClick={() => updateStatus(q.id, 'rejected')}
                className="px-4 bg-red-50 text-red-700 border border-red-300 py-2 rounded-lg text-sm font-medium">
                Reject
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

import { motion } from "framer-motion";
import { GraduationCap, Headphones, BarChart3, Target, ChevronRight, Volume2, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import SessionCard from "@/components/SessionCard";
import ScoreRadar from "@/components/ScoreRadar";
import ScoreCard from "@/components/ScoreCard";
import { useNavigate } from "react-router-dom";
import { LineChart, Line, XAxis, YAxis, ResponsiveContainer, Tooltip } from "recharts";
import { useAuth } from "@/contexts/AuthContext";
import { useEffect, useState, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";

interface UserProgress {
  sessions_completed: number;
  total_score: number;
  best_score: number;
  practice_hours: number;
  accuracy: number;
  clarity: number;
  fluency: number;
  pronunciation: number;
  professional_tone: number;
}

interface PastSession {
  date: string;
  overall: number;
  accuracy: number;
  clarity: number;
  fluency: number;
  pronunciation: number;
  professional_tone: number;
}

interface DbSession {
  id: string;
  type: "essay" | "just_a_minute" | "conversation";
  topic: string;
  score: number | null;
  created_at: string;
}

interface TrainingModule {
  id: string;
  title: string;
  description: string;
  duration: string;
  status: "available" | "locked" | "completed";
  score?: number;
}

const Index = () => {
  const { user, signOut } = useAuth();
  const navigate = useNavigate();
  const [progress, setProgress] = useState<UserProgress | null>(null);
  const [pastSessions, setPastSessions] = useState<PastSession[]>([]);
  const [dbSessions, setDbSessions] = useState<DbSession[]>([]);
  const [trainingModules, setTrainingModules] = useState<TrainingModule[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchUserData = useCallback(async () => {
    if (!user) return;

    try {
      const { data: progressData } = await supabase
        .from('user_progress')
        .select('*')
        .eq('user_id', user.id)
        .single();

      const { data: pastSessionsData } = await supabase
        .from('past_sessions')
        .select('*')
        .eq('user_id', user.id)
        .order('date', { ascending: true });

      const { data: userSessions } = await supabase
        .from('sessions')
        .select('*')
        .eq('user_id', user.id)
        .order('created_at', { ascending: false });

      setProgress(progressData);
      setPastSessions(pastSessionsData || []);
      setDbSessions((userSessions || []) as DbSession[]);

      // Build training module list with dynamic status/score
      const baseModules: TrainingModule[] = [
        {
          id: '1',
          title: 'Workplace Discussion',
          description: 'Navigate a project status update meeting with stakeholders',
          duration: '2 min',
          status: 'available',
        },
        {
          id: '2',
          title: 'Client Interaction',
          description: "Handle a client's concerns about timelines and deliverables",
          duration: '2 min',
          status: 'available',
        },
        {
          id: '3',
          title: 'Team Meeting',
          description: 'Lead a sprint retrospective with development and design teams',
          duration: '2 min',
          status: 'available',
        },
        {
          id: 'essay',
          title: 'Essay Writing',
          description: 'Write a 250-300 word essay on a topic and get AI evaluation',
          duration: '15 min',
          status: 'available',
        },
        {
          id: 'jam',
          title: 'Just a Minute',
          description: 'Speak for 1 minute on a topic and get AI feedback',
          duration: '2 min',
          status: 'available',
        },
        {
          id: 'read-aloud',
          title: 'Read Aloud',
          description: 'Read a sentence aloud and get pronunciation feedback',
          duration: '1 min',
          status: 'available',
        },
      ];

      const updatedModules: TrainingModule[] = baseModules.map((module) => {
        if (module.id === 'essay') {
          const lastEssay = ((userSessions || []) as DbSession[])
            .filter((s) => s.type === 'essay' && s.score !== null)
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];

          if (lastEssay) return { ...module, status: 'completed', score: lastEssay.score || 0 };
        }

        if (module.id === 'jam') {
          const lastJam = ((userSessions || []) as DbSession[])
            .filter((s) => s.type === 'just_a_minute' && s.score !== null)
            .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())[0];

          if (lastJam) return { ...module, status: 'completed', score: lastJam.score || 0 };
        }

        return module;
      });

      setTrainingModules(updatedModules);

    } catch (error) {
      console.error('Error fetching user data:', error);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;

    fetchUserData();

    const channel = supabase
      .channel('realtime-dashboard')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'sessions', filter: `user_id=eq.${user.id}` },
        () => fetchUserData()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_progress', filter: `user_id=eq.${user.id}` },
        () => fetchUserData()
      )
      .subscribe();

    const interval = setInterval(fetchUserData, 15000); // fallback refresh every 15s

    return () => {
      clearInterval(interval);
      supabase.removeChannel(channel);
    };
  }, [fetchUserData, user]);

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center">Loading...</div>;
  }

  const dbAverageScore = dbSessions.length
    ? Math.round(
        dbSessions
          .filter((s) => s.score !== null)
          .map((s) => s.score || 0)
          .reduce((sum, score) => sum + score, 0) /
          Math.max(dbSessions.filter((s) => s.score !== null).length, 1)
      )
    : 0;

  const overallScore = progress
    ? Math.round(progress.total_score / Math.max(progress.sessions_completed, 1))
    : dbAverageScore;

  const completedSessionsCount = dbSessions.filter((s) => s.score !== null).length;

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="container mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center overflow-hidden">
              <img src="/logo.svg" alt="Anurag University Logo" className="w-8 h-8" />
            </div>
            <div>
              <h1 className="text-lg font-bold text-foreground">Anurag University</h1>
              <p className="text-xs text-muted-foreground">Communication Trainer</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="text-right mr-3 hidden sm:block">
              <p className="text-sm font-medium text-foreground">{user?.user_metadata?.full_name || "Student"}</p>
              <p className="text-xs text-muted-foreground">{user?.email}</p>
            </div>
            <Button variant="ghost" size="sm" onClick={signOut} title="Sign Out">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-8 space-y-8">
        {/* Hero Section */}
        <motion.section
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="rounded-2xl p-8 md:p-12 text-primary-foreground relative overflow-hidden"
          style={{ background: "var(--gradient-hero)" }}
        >
          <div className="relative z-10 max-w-xl">
            <div className="flex items-center gap-2 mb-4">
              <Volume2 className="w-5 h-5" />
              <span className="text-sm font-medium opacity-90">Voice-Only Training</span>
            </div>
            <h2 className="text-3xl md:text-4xl font-bold mb-3">
              Master Professional Communication
            </h2>
            <p className="text-base opacity-85 mb-6 leading-relaxed">
              Practice real-world corporate conversations, get AI-powered feedback on your listening and speaking skills, and prepare for top MNC interviews.
            </p>
            <Button
              variant="hero"
              className="bg-card text-foreground hover:bg-card/90"
              onClick={() => navigate("/session")}
            >
              Start Training <ChevronRight className="ml-1 h-4 w-4" />
            </Button>
          </div>
          <div className="absolute right-0 top-0 bottom-0 w-1/3 opacity-10">
            <Headphones className="w-full h-full" />
          </div>
        </motion.section>

        {/* Stats Row */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          {[
            { icon: Headphones, label: "Sessions Done", value: progress?.sessions_completed || completedSessionsCount || 0 },
            { icon: Target, label: "Avg Score", value: `${overallScore}%` },
            {
              icon: BarChart3,
              label: "Best Score",
              value: `${progress?.best_score || Math.max(0, ...dbSessions.filter((s)=>s.score!==null).map((s)=>s.score||0))}%`,
            },
            {
              icon: Volume2,
              label: "Practice Hours",
              value: `${(progress?.practice_hours ?? completedSessionsCount / 60).toFixed(3)}h`,
            },
          ].map((stat, i) => (
            <motion.div
              key={stat.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.1 * i, duration: 0.4 }}
            >
              <Card>
                <CardContent className="p-4 flex items-center gap-3">
                  <div className="w-10 h-10 rounded-lg bg-accent flex items-center justify-center shrink-0">
                    <stat.icon className="w-5 h-5 text-primary" />
                  </div>
                  <div>
                    <p className="text-2xl font-bold text-foreground">{stat.value}</p>
                    <p className="text-xs text-muted-foreground">{stat.label}</p>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          ))}
        </div>

        <div className="grid lg:grid-cols-3 gap-8">
          {/* Sessions */}
          <div className="lg:col-span-2 space-y-8">
            <div className="space-y-4">
              <h3 className="text-xl font-bold text-foreground">Listening and Answering</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {trainingModules.filter(m => ['1', '2', '3'].includes(m.id)).map((session, i) => (
                  <SessionCard
                    key={session.id}
                    id={session.id}
                    title={session.title}
                    description={session.description}
                    duration={session.duration}
                    status={session.status}
                    score={session.score}
                    index={i}
                    onClick={() => navigate('/session')}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-xl font-bold text-foreground">Speaking</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {trainingModules.filter(m => ['jam', 'read-aloud'].includes(m.id)).map((session, i) => (
                  <SessionCard
                    key={session.id}
                    id={session.id}
                    title={session.title}
                    description={session.description}
                    duration={session.duration}
                    status={session.status}
                    score={session.score}
                    index={i}
                    onClick={() => {
                      if (session.id === 'jam') navigate('/just-a-minute');
                      else if (session.id === 'read-aloud') navigate('/read-aloud');
                    }}
                  />
                ))}
              </div>
            </div>

            <div className="space-y-4">
              <h3 className="text-xl font-bold text-foreground">Writing</h3>
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {trainingModules.filter(m => ['essay'].includes(m.id)).map((session, i) => (
                  <SessionCard
                    key={session.id}
                    id={session.id}
                    title={session.title}
                    description={session.description}
                    duration={session.duration}
                    status={session.status}
                    score={session.score}
                    index={i}
                    onClick={() => navigate('/essay')}
                  />
                ))}
              </div>
            </div>
          </div>

          {/* Performance Panel */}
          <div className="space-y-4">
            <h3 className="text-xl font-bold text-foreground">Your Performance</h3>
            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground font-medium">Skill Breakdown</CardTitle>
              </CardHeader>
              <CardContent>
                <ScoreRadar scores={progress ? {
                  accuracy: progress.accuracy,
                  clarity: progress.clarity,
                  fluency: progress.fluency,
                  pronunciation: progress.pronunciation,
                  professionalTone: progress.professional_tone,
                } : { accuracy: 0, clarity: 0, fluency: 0, pronunciation: 0, professionalTone: 0 }} />
              </CardContent>
            </Card>

            <Card>
              <CardHeader className="pb-2">
                <CardTitle className="text-sm text-muted-foreground font-medium">Progress Trend</CardTitle>
              </CardHeader>
              <CardContent>
                <ResponsiveContainer width="100%" height={120}>
                  <LineChart data={pastSessions}>
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} axisLine={false} tickLine={false} />
                    <YAxis hide domain={[0, 100]} />
                    <Tooltip />
                    <Line type="monotone" dataKey="overall" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ fill: "hsl(var(--primary))", r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>

            <Card>
              <CardContent className="p-4 space-y-3">
                <p className="text-sm font-medium text-foreground">Score Details</p>
                <ScoreCard label="Accuracy" score={progress?.accuracy || 0} delay={0} />
                <ScoreCard label="Clarity" score={progress?.clarity || 0} delay={0.05} />
                <ScoreCard label="Fluency" score={progress?.fluency || 0} delay={0.1} />
                <ScoreCard label="Pronunciation" score={progress?.pronunciation || 0} delay={0.15} />
                <ScoreCard label="Professional Tone" score={progress?.professional_tone || 0} delay={0.2} />

                {dbSessions.length > 0 && (
                  <div className="mt-4">
                    <p className="text-sm font-medium text-foreground">Recent activity</p>
                    <ul className="mt-2 space-y-2 text-xs text-muted-foreground">
                      {dbSessions.slice(0, 5).map((item) => (
                        <li key={item.id} className="rounded-lg bg-surface p-2">
                          <div className="flex justify-between">
                            <span className="font-medium text-foreground">{item.type === 'essay' ? 'Essay' : item.type === 'just_a_minute' ? 'Just a Minute' : 'Conversation'}</span>
                            <span>{item.score !== null ? `${item.score}%` : 'Pending'}</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground">{new Date(item.created_at).toLocaleDateString()}</div>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Comprehensive Analysis Button */}
            <Card className="border-primary/20 bg-primary/5">
              <CardContent className="p-4">
                <div className="text-center space-y-3">
                  <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center mx-auto">
                    <BarChart3 className="w-6 h-6 text-primary" />
                  </div>
                  <div>
                    <h4 className="font-semibold text-foreground">Comprehensive Analysis</h4>
                    <p className="text-xs text-muted-foreground mt-1">
                      Get AI-powered insights on all your training sessions
                    </p>
                  </div>
                  <Button
                    onClick={() => navigate('/analysis')}
                    className="w-full bg-primary hover:bg-primary/90"
                    size="sm"
                  >
                    View Full Analysis
                  </Button>
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </main>
    </div>
  );
};

export default Index;

import { Check, Cpu, Moon, Sun } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useConference } from '../context/ConferenceContext';
import { api } from '../services/api';
import type { CurrencyCode } from '../shared/types';

export default function SettingsPage() {
  const { plan, activeEventId, theme, setTheme, currency, setCurrency, providerStatus, refreshPlan, refreshEvents, notify } =
    useConference();

  const [eventName, setEventName] = useState('');
  const [organization, setOrganization] = useState('');
  const [expectedAttendees, setExpectedAttendees] = useState(1000);
  const [totalBudget, setTotalBudget] = useState(1500000);
  const [timezone, setTimezone] = useState('Asia/Kolkata');

  useEffect(() => {
    if (plan?.event) {
      setEventName(plan.event.name);
      setOrganization(plan.event.organization);
      setExpectedAttendees(plan.event.expected_attendees);
      setTotalBudget(plan.event.total_budget);
      setTimezone(plan.event.timezone);
    }
  }, [plan?.event]);

  if (!plan) return null;

  const handleSavePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await api.updateEvent(activeEventId, {
        name: eventName,
        organization,
        expected_attendees: Number(expectedAttendees),
        total_budget: Number(totalBudget),
        currency,
        timezone,
      });
      await refreshEvents();
      await refreshPlan();
      notify('Conference settings updated.', 'success');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to update settings', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight">Settings & Preferences</h1>
        <p className="text-sm text-[#57534E] dark:text-[#A8A29E]">
          Configure workspace appearance, currency display, event parameters, and inspect AI runtime status.
        </p>
      </div>

      {/* Appearance & Currency */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-5">
        <h2 className="font-display text-base font-semibold">Workspace Appearance & Formatting</h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <div className="space-y-2">
            <div className="font-medium">Visual Theme</div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setTheme('light')}
                className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 font-medium transition-colors ${
                  theme === 'light'
                    ? 'border-[#C2410C] bg-[#C2410C]/15 text-[#C2410C]'
                    : 'border-[#E6DFD3] dark:border-[#312B26] text-[#57534E] dark:text-[#A8A29E]'
                }`}
              >
                <Sun className="h-4 w-4" /> Warm Ivory
              </button>
              <button
                type="button"
                onClick={() => setTheme('dark')}
                className={`flex-1 inline-flex items-center justify-center gap-2 rounded-lg border px-4 py-2.5 font-medium transition-colors ${
                  theme === 'dark'
                    ? 'border-[#EA580C] bg-[#EA580C]/15 text-[#EA580C]'
                    : 'border-[#E6DFD3] dark:border-[#312B26] text-[#57534E] dark:text-[#A8A29E]'
                }`}
              >
                <Moon className="h-4 w-4" /> Warm Charcoal
              </button>
            </div>
          </div>

          <div className="space-y-2">
            <div className="font-medium">Budget Currency</div>
            <div className="flex gap-2">
              {(['INR', 'USD'] as CurrencyCode[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setCurrency(code)}
                  className={`flex-1 rounded-lg border px-4 py-2.5 font-mono-num font-semibold transition-colors ${
                    currency === code
                      ? 'border-[#C2410C] bg-[#C2410C]/15 text-[#C2410C] dark:border-[#EA580C] dark:text-[#EA580C]'
                      : 'border-[#E6DFD3] dark:border-[#312B26] text-[#57534E] dark:text-[#A8A29E]'
                  }`}
                >
                  {code === 'INR' ? 'INR (₹)' : 'USD ($)'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Active Event Configuration */}
      <form onSubmit={handleSavePreferences} className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-4">
        <h2 className="font-display text-base font-semibold">Active Conference Parameters</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
          <label className="space-y-1.5">
            <span>Conference Name</span>
            <input value={eventName} onChange={(e) => setEventName(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
          </label>
          <label className="space-y-1.5">
            <span>Organization</span>
            <input value={organization} onChange={(e) => setOrganization(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
          </label>
          <label className="space-y-1.5">
            <span>Expected Attendees</span>
            <input type="number" min={1} value={expectedAttendees} onChange={(e) => setExpectedAttendees(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
          </label>
          <label className="space-y-1.5">
            <span>Total Budget ({currency})</span>
            <input type="number" min={0} value={totalBudget} onChange={(e) => setTotalBudget(Number(e.target.value))} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm font-mono-num" />
          </label>
          <label className="space-y-1.5">
            <span>Timezone</span>
            <input value={timezone} onChange={(e) => setTimezone(e.target.value)} className="w-full rounded-lg border border-[#E6DFD3] dark:border-[#312B26] bg-transparent px-3 py-2 text-sm" />
          </label>
        </div>
        <button type="submit" className="inline-flex items-center gap-2 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] px-4 py-2 text-xs font-semibold text-white transition-colors">
          <Check className="h-3.5 w-3.5" /> Save Event Parameters
        </button>
      </form>

      {/* AI Engine Readiness (Read-only server environment status) */}
      <div className="rounded-xl border border-[#E6DFD3] dark:border-[#312B26] bg-white dark:bg-[#1E1B18] p-6 space-y-3">
        <div className="flex items-center gap-2">
          <Cpu className="h-4 w-4 text-[#C2410C] dark:text-[#EA580C]" />
          <h2 className="font-display text-base font-semibold">Server AI Orchestration Engine</h2>
        </div>
        <p className="text-xs text-[#57534E] dark:text-[#A8A29E]">
          Provider credentials are managed securely via backend environment variables and never exposed to the browser.
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs pt-2">
          <div className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-3">
            <div className="text-[#57534E] dark:text-[#A8A29E]">Active Execution Engine</div>
            <div className="mt-1 font-mono-num font-bold uppercase text-[#0F766E] dark:text-[#14B8A6]">
              {providerStatus?.activeMode ?? 'demo'}
            </div>
          </div>
          <div className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-3">
            <div className="text-[#57534E] dark:text-[#A8A29E]">1. Groq Cloud</div>
            <div className="mt-1 font-mono-num font-semibold">
              {providerStatus?.groqConfigured ? `Ready (${providerStatus.groqModel})` : 'Standby'}
            </div>
          </div>
          <div className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-3">
            <div className="text-[#57534E] dark:text-[#A8A29E]">2. xAI Grok API</div>
            <div className="mt-1 font-mono-num font-semibold">
              {providerStatus?.grokConfigured ? `Ready (${providerStatus.grokModel})` : 'Standby'}
            </div>
          </div>
          <div className="rounded-lg border border-[#E6DFD3] dark:border-[#312B26] p-3">
            <div className="text-[#57534E] dark:text-[#A8A29E]">3. Gemini Fallback</div>
            <div className="mt-1 font-mono-num font-semibold">
              {providerStatus?.geminiConfigured ? `Ready (${providerStatus.geminiModel})` : 'Local Autonomous Fallback'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

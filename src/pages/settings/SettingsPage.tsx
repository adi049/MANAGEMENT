import { useEffect, useState, type FormEvent } from 'react'
import { Building2, Check, KeyRound, MonitorCog, ShieldCheck, UserRound } from 'lucide-react'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Input, Select, Textarea } from '../../components/ui/Input'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../context/ToastContext'
import { BUSINESS_TYPES } from '../../lib/constants'
import * as validators from '../../lib/validators'
import * as businessService from '../../services/business.service'
import * as retentionService from '../../services/retention.service'
import { supabase } from '../../lib/supabase'
import type { BusinessType } from '../../types'

const REDUCE_MOTION_KEY = 'luna-management.reduce-motion'
function readReduceMotion() { try { return localStorage.getItem(REDUCE_MOTION_KEY) === 'true' } catch { return false } }
function applyReduceMotion(enabled: boolean) { document.documentElement.dataset.reduceMotion = enabled ? 'true' : 'false'; try { localStorage.setItem(REDUCE_MOTION_KEY, String(enabled)) } catch {} }

export function SettingsPage() {
  const { user, business, refreshBusiness } = useAuth()
  const toast = useToast()
  const [role, setRole] = useState<retentionService.BusinessRole | null>(null)
  const [loadingRole, setLoadingRole] = useState(true)
  const [saving, setSaving] = useState(false)
  const [businessError, setBusinessError] = useState<string | null>(null)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [changingPassword, setChangingPassword] = useState(false)
  const [reduceMotion, setReduceMotion] = useState(readReduceMotion)
  const [name, setName] = useState(''), [type, setType] = useState<BusinessType>('library'), [phone, setPhone] = useState(''), [email, setEmail] = useState(''), [address, setAddress] = useState(''), [retentionDays, setRetentionDays] = useState('90')
  const [errors, setErrors] = useState<{name?:string;phone?:string;email?:string;retentionDays?:string}>({})
  const [newPassword, setNewPassword] = useState(''), [confirmPassword, setConfirmPassword] = useState('')

  useEffect(() => { if (!business) return; setName(business.name); setType(business.business_type); setPhone(business.phone ?? ''); setEmail(business.email ?? ''); setAddress(business.address ?? ''); setRetentionDays(String(business.retention_days || 90)) }, [business])
  useEffect(() => { applyReduceMotion(reduceMotion) }, [reduceMotion])
  useEffect(() => { let mounted=true; if (!business || !user) { setLoadingRole(false); return }; setLoadingRole(true); retentionService.getMyBusinessRole(business.id,user.id).then(v=>{if(mounted){setRole(v);setLoadingRole(false)}}); return ()=>{mounted=false} }, [business,user])

  async function saveBusiness(e: FormEvent) {
    e.preventDefault(); setBusinessError(null)
    const retention=Number(retentionDays)
    const next={name:validators.required(name)??undefined,phone:validators.optionalPhone(phone)??undefined,email:validators.optionalEmail(email)??undefined,retentionDays:Number.isInteger(retention)&&retention>=1&&retention<=3650?undefined:'Enter a whole number between 1 and 3650 days.'}
    setErrors(next); if(Object.values(next).some(Boolean)) return
    setSaving(true)
    const result=await businessService.updateBusinessSettings({businessId:business!.id,name:name.trim(),type,phone:phone.trim(),email:email.trim(),address:address.trim(),retentionDays:retention})
    setSaving(false)
    if(result.error||!result.data){setBusinessError(result.error??'Unable to save business settings.');return}
    await refreshBusiness(); toast.success('Business settings saved.')
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault(); setPasswordError(null)
    if(newPassword.length<8){setPasswordError('Password must be at least 8 characters.');return}
    if(newPassword!==confirmPassword){setPasswordError('Passwords do not match.');return}
    setChangingPassword(true); const {error}=await supabase.auth.updateUser({password:newPassword}); setChangingPassword(false)
    if(error){console.error('[settings] password update failed:',error);setPasswordError(error.message.toLowerCase().includes('same password')?'Choose a different password.':'Unable to change your password right now. Please try again.');return}
    setNewPassword('');setConfirmPassword('');toast.success('Password changed successfully.')
  }

  const owner=role==='owner', canEdit=owner&&!loadingRole
  return <div className="space-y-5">
    <div><h1 className="text-xl font-semibold tracking-tight text-zinc-50">Settings</h1><p className="mt-1 text-sm text-zinc-500">Manage your workspace, security and interface preferences.</p></div>
    <Card>
      <div className="flex items-center gap-3 border-b border-white/[0.06] px-5 py-4"><div className="flex h-9 w-9 items-center justify-center rounded-lg border border-brand-500/20 bg-brand-500/10"><Building2 className="h-4 w-4 text-brand-300"/></div><div><h2 className="text-sm font-semibold text-zinc-100">Business profile</h2><p className="text-[12px] text-zinc-500">Details shown across the workspace.</p></div><span className="ml-auto rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-400">{role??'Checking access…'}</span></div>
      <form onSubmit={saveBusiness} noValidate className="space-y-4 p-5">
        {businessError&&<p role="alert" className="text-[13px] text-rose-400">{businessError}</p>}
        <div className="grid gap-4 sm:grid-cols-2"><Input label="Business name" value={name} onChange={e=>setName(e.target.value)} error={errors.name} disabled={!canEdit} required/><Select label="Business type" value={type} onChange={e=>setType(e.target.value as BusinessType)} disabled={!canEdit}>{BUSINESS_TYPES.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</Select></div>
        <div className="grid gap-4 sm:grid-cols-2"><Input type="tel" label="Phone" value={phone} onChange={e=>setPhone(e.target.value)} error={errors.phone} disabled={!canEdit}/><Input type="email" label="Business email" value={email} onChange={e=>setEmail(e.target.value)} error={errors.email} disabled={!canEdit}/></div>
        <Textarea label="Address" value={address} onChange={e=>setAddress(e.target.value)} disabled={!canEdit}/>
        <div className="rounded-xl border border-white/[0.06] bg-ink-850/60 p-4"><div className="flex items-start justify-between gap-4"><div><p className="text-[13px] font-medium text-zinc-200">Inactive-member retention</p><p className="mt-1 max-w-xl text-[12px] leading-relaxed text-zinc-500">Permanent deletion becomes eligible only after archive plus this many days since deactivation.</p></div><div className="w-28 shrink-0"><Input type="number" min={1} max={3650} label="Days" value={retentionDays} onChange={e=>setRetentionDays(e.target.value)} error={errors.retentionDays} disabled={!canEdit}/></div></div></div>
        {canEdit&&<div className="flex justify-end"><Button type="submit" loading={saving} loadingText="Saving…">Save changes</Button></div>}
        {!loadingRole&&!owner&&<p className="text-[12px] text-zinc-600">Only the business owner can change workspace settings.</p>}
      </form>
    </Card>
    <div className="grid gap-5 lg:grid-cols-2">
      <Card><div className="flex items-center gap-3 border-b border-white/[0.06] px-5 py-4"><div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]"><ShieldCheck className="h-4 w-4 text-zinc-300"/></div><div><h2 className="text-sm font-semibold text-zinc-100">Account security</h2><p className="text-[12px] text-zinc-500">Keep your sign-in credentials current.</p></div></div><form onSubmit={changePassword} noValidate className="space-y-4 p-5"><Input label="Signed-in email" value={user?.email??''} readOnly disabled icon={UserRound}/><Input type="password" label="New password" value={newPassword} onChange={e=>setNewPassword(e.target.value)} hint="Use at least 8 characters." disabled={changingPassword} icon={KeyRound} autoComplete="new-password"/><Input type="password" label="Confirm new password" value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} error={passwordError??undefined} disabled={changingPassword} autoComplete="new-password"/><div className="flex justify-end"><Button type="submit" variant="secondary" loading={changingPassword} loadingText="Updating…">Change password</Button></div></form></Card>
      <Card><div className="flex items-center gap-3 border-b border-white/[0.06] px-5 py-4"><div className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/[0.08] bg-white/[0.03]"><MonitorCog className="h-4 w-4 text-zinc-300"/></div><div><h2 className="text-sm font-semibold text-zinc-100">Appearance & accessibility</h2><p className="text-[12px] text-zinc-500">Preferences are saved on this device.</p></div></div><div className="space-y-4 p-5"><div className="rounded-xl border border-white/[0.06] bg-ink-850/60 p-4"><div className="flex items-start justify-between gap-4"><div><p className="text-[13px] font-medium text-zinc-200">Reduce motion</p><p className="mt-1 text-[12px] leading-relaxed text-zinc-500">Disable interface animations without changing the layout.</p></div><button type="button" role="switch" aria-checked={reduceMotion} onClick={()=>setReduceMotion(v=>!v)} className={`relative mt-0.5 h-6 w-11 shrink-0 rounded-full border ${reduceMotion?'border-brand-400/40 bg-brand-500/70':'border-white/10 bg-ink-700'}`}><span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm ${reduceMotion?'translate-x-[22px]':'translate-x-0.5'}`}/></button></div>{reduceMotion&&<p className="mt-3 flex items-center gap-1.5 text-[11px] text-brand-300"><Check className="h-3.5 w-3.5"/>Reduced motion is enabled.</p>}</div><div className="rounded-xl border border-white/[0.06] bg-ink-850/60 p-4"><p className="text-[13px] font-medium text-zinc-200">Theme</p><p className="mt-1 text-[12px] text-zinc-500">LUNA MANAGEMENT uses its dark workspace theme consistently across modules.</p><span className="mt-3 inline-flex rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 text-[11px] text-zinc-400">Dark workspace</span></div></div></Card>
    </div>
  </div>
}

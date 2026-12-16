'use client';

import React, { useEffect, useMemo } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Loader2, Mail, MapPin, Phone, Save, ShieldCheck, Store, User as UserIcon } from 'lucide-react';
import { userService } from '@/services/userService';
import { useAuthStore } from '@/stores/auth.store';
import { useBranchStore } from '@/stores/branch.store';
import { useTranslation } from '@/hooks/useTranslation';
import { getApiErrorMessage } from '@/utils/error';
import {
  getLocalizedBranchAddress,
  getLocalizedBranchCity,
  getLocalizedBranchName,
} from '@/utils/localize';

export function ProfileForm() {
  const queryClient = useQueryClient();
  const { t, locale } = useTranslation();
  const { user, updateUser } = useAuthStore();
  const { selectedBranch } = useBranchStore();

  const { data: profile, isLoading } = useQuery({
    queryKey: ['my-profile', user?.id ?? 'guest'],
    queryFn: () => userService.getMyProfile(),
    enabled: Boolean(user),
  });

  const activeUser = profile || user;

  const profileSchema = useMemo(
    () =>
      z.object({
        fullName: z.string().trim().min(2, t.profilePage.validationName),
        phone: z
          .string()
          .trim()
          .regex(/^[0-9+\-\s]{9,15}$/, t.profilePage.validationPhone),
      }),
    [t]
  );

  type ProfileFormValues = z.infer<typeof profileSchema>;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      fullName: activeUser?.fullName || '',
      phone: activeUser?.phone || '',
    },
  });

  useEffect(() => {
    if (activeUser) {
      reset({
        fullName: activeUser.fullName || '',
        phone: activeUser.phone || '',
      });
    }
  }, [activeUser, reset]);

  const updateMutation = useMutation({
    mutationFn: (values: ProfileFormValues) =>
      userService.updateMyProfile({
        fullName: values.fullName.trim(),
        phone: values.phone.trim(),
      }),
    onSuccess: (updated) => {
      if (updated) {
        updateUser(updated);
      }
      queryClient.invalidateQueries({ queryKey: ['my-profile'] });
      toast.success(t.profilePage.saveSuccessToast);
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, t.profilePage.saveErrorToast));
    },
  });

  if (isLoading && !activeUser) {
    return (
      <div className="rounded-3xl border border-[#E8DFD1] bg-white p-6 sm:p-8 space-y-5 animate-pulse">
        <div className="h-6 w-48 rounded bg-stone-200" />
        <div className="h-4 w-72 rounded bg-stone-100" />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4">
          <div className="h-12 rounded-2xl bg-stone-100" />
          <div className="h-12 rounded-2xl bg-stone-100" />
        </div>
        <div className="h-11 w-44 rounded-2xl bg-stone-200" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="rounded-3xl border border-[#E8DFD1] bg-white p-6 sm:p-8 shadow-2xs space-y-6">
        <div className="border-b border-stone-100 pb-4">
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#231812]">
            {t.profilePage.title}
          </h2>
          <p className="text-xs sm:text-sm text-stone-500 mt-1">{t.profilePage.subtitle}</p>
        </div>

        <form onSubmit={handleSubmit((vals) => updateMutation.mutate(vals))} className="space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            {/* Email Readonly */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-[#F37021]" />
                <span>{t.profilePage.emailLabel}</span>
              </label>
              <input
                type="email"
                value={activeUser?.email || ''}
                disabled
                className="w-full rounded-2xl border border-stone-200 bg-stone-100 px-4 py-3 text-sm text-stone-500 cursor-not-allowed"
              />
              <p className="text-[11px] text-stone-400">{t.profilePage.emailReadonlyHint}</p>
            </div>

            {/* Role Readonly */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-stone-700 flex items-center gap-1.5">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                <span>{t.profilePage.roleLabel}</span>
              </label>
              <div className="flex h-[46px] items-center rounded-2xl border border-emerald-200 bg-emerald-50/60 px-4 text-xs font-bold text-emerald-800">
                {t.profilePage.roleCustomer} ({activeUser?.role || 'CUSTOMER'})
              </div>
            </div>

            {/* Full Name */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#231812] flex items-center gap-1.5">
                <UserIcon className="w-3.5 h-3.5 text-[#F37021]" />
                <span>{t.profilePage.fullNameLabel}</span>
              </label>
              <input
                type="text"
                {...register('fullName')}
                placeholder={t.profilePage.fullNamePlaceholder}
                className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#231812] outline-none transition focus:border-[#F37021]"
              />
              {errors.fullName && (
                <p className="text-xs font-semibold text-red-600">{errors.fullName.message}</p>
              )}
            </div>

            {/* Phone */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-[#231812] flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 text-[#F37021]" />
                <span>{t.profilePage.phoneLabel}</span>
              </label>
              <input
                type="tel"
                {...register('phone')}
                placeholder={t.profilePage.phonePlaceholder}
                className="w-full rounded-2xl border border-stone-300 bg-white px-4 py-3 text-sm text-[#231812] outline-none transition focus:border-[#F37021]"
              />
              {errors.phone && (
                <p className="text-xs font-semibold text-red-600">{errors.phone.message}</p>
              )}
            </div>
          </div>

          <div className="pt-2">
            <button
              type="submit"
              disabled={updateMutation.isPending}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#231812] hover:bg-[#F37021] disabled:opacity-50 px-6 py-3 text-xs font-bold text-white transition cursor-pointer shadow-xs"
            >
              {updateMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Save className="w-4 h-4" />
              )}
              <span>
                {updateMutation.isPending ? t.profilePage.savingBtn : t.profilePage.saveBtn}
              </span>
            </button>
          </div>
        </form>
      </div>

      {/* Current Serving Branch Info Card */}
      {selectedBranch && (
        <div className="rounded-3xl border border-[#E8DFD1] bg-white p-6 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-orange-50 text-[#F37021] flex items-center justify-center shrink-0">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#231812]">
                {t.profilePage.currentBranchTitle}:{' '}
                <span className="text-[#F37021]">
                  {getLocalizedBranchName(selectedBranch, locale)}
                </span>
              </h3>
              <p className="text-xs text-stone-500 mt-0.5 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                <span>
                  {getLocalizedBranchAddress(selectedBranch, locale)},{' '}
                  {getLocalizedBranchCity(selectedBranch, locale)}
                </span>
              </p>
              <p className="text-[11px] text-stone-400 mt-1">{t.profilePage.currentBranchDesc}</p>
            </div>
          </div>

          <Link
            href="/stores"
            className="inline-flex items-center justify-center rounded-2xl border border-[#E8DFD1] bg-[#FAF7F2] hover:border-[#F37021] px-4 py-2.5 text-xs font-bold text-[#231812] transition shrink-0"
          >
            {t.accountCenter.changeBranchLink}
          </Link>
        </div>
      )}
    </div>
  );
}

export default ProfileForm;

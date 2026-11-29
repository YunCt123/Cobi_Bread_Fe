'use client';

import React, { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  CheckCircle2,
  Edit3,
  Loader2,
  MapPin,
  Phone,
  Plus,
  Star,
  Trash2,
  User as UserIcon,
  X,
} from 'lucide-react';
import { userService } from '@/services/userService';
import { useTranslation } from '@/hooks/useTranslation';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { EmptyState } from '@/components/common/EmptyState';
import { OrderListSkeleton } from '@/components/common/Skeletons';
import { getApiErrorMessage } from '@/utils/error';
import {
  normalizeAddresses,
  removeAddress,
  setDefaultAddress,
  upsertAddress,
} from '@/utils/address';
import type { UserAddress } from '@/types/user';

export function AddressBook() {
  const queryClient = useQueryClient();
  const { t } = useTranslation();

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<UserAddress | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const { data: profile, isLoading } = useQuery({
    queryKey: ['my-profile'],
    queryFn: () => userService.getMyProfile(),
  });

  const addresses = useMemo(
    () => normalizeAddresses(profile?.addresses),
    [profile?.addresses]
  );

  const addressSchema = useMemo(
    () =>
      z.object({
        label: z.string().trim().optional(),
        recipientName: z.string().trim().min(2, t.checkoutPage.validationName),
        phone: z
          .string()
          .trim()
          .regex(/^[0-9+\-\s]{9,15}$/, t.checkoutPage.validationPhone),
        address: z.string().trim().min(5, t.checkoutPage.validationAddress),
        isDefault: z.boolean().optional(),
      }),
    [t]
  );

  type AddressFormValues = z.infer<typeof addressSchema>;

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AddressFormValues>({
    resolver: zodResolver(addressSchema),
    defaultValues: {
      label: '',
      recipientName: '',
      phone: '',
      address: '',
      isDefault: false,
    },
  });

  const saveAddressesMutation = useMutation({
    mutationFn: (nextList: UserAddress[]) =>
      userService.updateMyProfile({ addresses: nextList }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['my-profile'] });
    },
    onError: (err: unknown) => {
      toast.error(getApiErrorMessage(err, t.profilePage.saveErrorToast));
    },
  });

  const openAddModal = () => {
    setEditingAddress(null);
    reset({
      label: '',
      recipientName: profile?.fullName || '',
      phone: profile?.phone || '',
      address: '',
      isDefault: addresses.length === 0,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (addr: UserAddress) => {
    setEditingAddress(addr);
    reset({
      label: addr.label || '',
      recipientName: addr.recipientName,
      phone: addr.phone,
      address: addr.address,
      isDefault: Boolean(addr.isDefault),
    });
    setIsModalOpen(true);
  };

  const onSubmitForm = (values: AddressFormValues) => {
    const nextList = upsertAddress(addresses, {
      id: editingAddress?.id,
      label: values.label,
      recipientName: values.recipientName,
      phone: values.phone,
      address: values.address,
      isDefault: values.isDefault,
    });
    saveAddressesMutation.mutate(nextList, {
      onSuccess: () => {
        setIsModalOpen(false);
        setEditingAddress(null);
        toast.success(t.addressBookPage.addedSuccessToast);
      },
    });
  };

  const handleSetDefault = (id: string) => {
    const nextList = setDefaultAddress(addresses, id);
    saveAddressesMutation.mutate(nextList, {
      onSuccess: () => {
        toast.success(t.addressBookPage.defaultSuccessToast);
      },
    });
  };

  const handleConfirmDelete = () => {
    if (!deletingId) return;
    const nextList = removeAddress(addresses, deletingId);
    saveAddressesMutation.mutate(nextList, {
      onSuccess: () => {
        setDeletingId(null);
        toast.success(t.addressBookPage.deletedSuccessToast);
      },
    });
  };

  return (
    <div className="space-y-6">
      {/* Header Card */}
      <div className="rounded-3xl border border-[#E8DFD1] bg-white p-6 sm:p-8 shadow-2xs flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-xl sm:text-2xl font-bold text-[#231812]">
            {t.addressBookPage.title}
          </h2>
          <p className="text-xs sm:text-sm text-stone-500 mt-1">{t.addressBookPage.subtitle}</p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="inline-flex items-center gap-2 rounded-2xl bg-[#231812] hover:bg-[#F37021] px-5 py-3 text-xs font-bold text-white transition cursor-pointer shrink-0 shadow-xs"
        >
          <Plus className="w-4 h-4" />
          <span>{t.addressBookPage.addNewBtn}</span>
        </button>
      </div>

      {/* Address Cards */}
      {isLoading ? (
        <OrderListSkeleton count={2} />
      ) : addresses.length === 0 ? (
        <EmptyState
          icon={<MapPin className="w-6 h-6" />}
          title={t.addressBookPage.emptyTitle}
          description={t.addressBookPage.emptyDesc}
          action={
            <button
              type="button"
              onClick={openAddModal}
              className="inline-flex items-center gap-2 rounded-full bg-[#F37021] hover:bg-[#D95D14] px-6 py-2.5 text-xs font-bold text-white transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addressBookPage.addNewBtn}</span>
            </button>
          }
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {addresses.map((addr) => (
            <div
              key={addr.id}
              className={`rounded-3xl border bg-white p-5 sm:p-6 shadow-2xs flex flex-col justify-between gap-4 transition ${
                addr.isDefault ? 'border-[#F37021] ring-1 ring-[#F37021]/20' : 'border-[#E8DFD1]'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    {addr.label && (
                      <span className="rounded-lg bg-[#FAF7F2] border border-[#E8DFD1] px-2.5 py-0.5 text-[11px] font-bold text-[#231812]">
                        {addr.label}
                      </span>
                    )}
                    {addr.isDefault && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 border border-orange-200 px-2.5 py-0.5 text-[11px] font-bold text-[#F37021]">
                        <CheckCircle2 className="w-3 h-3" />
                        <span>{t.addressBookPage.defaultBadge}</span>
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditModal(addr)}
                      className="rounded-xl p-2 text-stone-500 hover:bg-stone-100 hover:text-[#231812] transition cursor-pointer"
                      title={t.addressBookPage.editBtn}
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingId(addr.id)}
                      className="rounded-xl p-2 text-stone-400 hover:bg-red-50 hover:text-red-600 transition cursor-pointer"
                      title={t.addressBookPage.deleteBtn}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                <div className="space-y-1 text-xs">
                  <p className="font-bold text-sm text-[#231812] flex items-center gap-1.5">
                    <UserIcon className="w-3.5 h-3.5 text-[#F37021] shrink-0" />
                    <span>{addr.recipientName}</span>
                  </p>
                  <p className="font-mono text-stone-600 flex items-center gap-1.5">
                    <Phone className="w-3.5 h-3.5 text-stone-400 shrink-0" />
                    <span>{addr.phone}</span>
                  </p>
                  <p className="text-stone-600 leading-relaxed flex items-start gap-1.5 pt-1">
                    <MapPin className="w-3.5 h-3.5 text-stone-400 shrink-0 mt-0.5" />
                    <span>{addr.address}</span>
                  </p>
                </div>
              </div>

              {!addr.isDefault && (
                <div className="pt-3 border-t border-stone-100">
                  <button
                    type="button"
                    disabled={saveAddressesMutation.isPending}
                    onClick={() => handleSetDefault(addr.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F37021] hover:underline cursor-pointer"
                  >
                    <Star className="w-3.5 h-3.5" />
                    <span>{t.addressBookPage.setDefaultBtn}</span>
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs">
          <div className="w-full max-w-lg rounded-3xl border border-[#E8DFD1] bg-white p-6 sm:p-7 shadow-2xl space-y-5">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h3 className="font-display text-lg font-bold text-[#231812]">
                {editingAddress ? t.addressBookPage.editTitle : t.addressBookPage.addTitle}
              </h3>
              <button
                type="button"
                onClick={() => setIsModalOpen(false)}
                className="rounded-xl p-1.5 text-stone-400 hover:bg-stone-100 hover:text-stone-700 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit(onSubmitForm)} className="space-y-4">
              <div className="space-y-1">
                <label className="text-xs font-bold text-stone-700">
                  {t.addressBookPage.labelField}
                </label>
                <input
                  type="text"
                  {...register('label')}
                  placeholder={t.addressBookPage.labelPlaceholder}
                  className="w-full rounded-2xl border border-stone-300 px-3.5 py-2.5 text-sm text-[#231812] outline-none focus:border-[#F37021]"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#231812]">
                    {t.addressBookPage.recipientField}
                  </label>
                  <input
                    type="text"
                    {...register('recipientName')}
                    placeholder={t.addressBookPage.recipientPlaceholder}
                    className="w-full rounded-2xl border border-stone-300 px-3.5 py-2.5 text-sm text-[#231812] outline-none focus:border-[#F37021]"
                  />
                  {errors.recipientName && (
                    <p className="text-xs font-semibold text-red-600">
                      {errors.recipientName.message}
                    </p>
                  )}
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-bold text-[#231812]">
                    {t.addressBookPage.phoneField}
                  </label>
                  <input
                    type="tel"
                    {...register('phone')}
                    placeholder={t.addressBookPage.phonePlaceholder}
                    className="w-full rounded-2xl border border-stone-300 px-3.5 py-2.5 text-sm text-[#231812] outline-none focus:border-[#F37021]"
                  />
                  {errors.phone && (
                    <p className="text-xs font-semibold text-red-600">{errors.phone.message}</p>
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-bold text-[#231812]">
                  {t.addressBookPage.addressField}
                </label>
                <textarea
                  rows={3}
                  {...register('address')}
                  placeholder={t.addressBookPage.addressPlaceholder}
                  className="w-full rounded-2xl border border-stone-300 px-3.5 py-2.5 text-sm text-[#231812] outline-none focus:border-[#F37021]"
                />
                {errors.address && (
                  <p className="text-xs font-semibold text-red-600">{errors.address.message}</p>
                )}
              </div>

              <label className="flex items-center gap-2.5 text-xs font-semibold text-[#231812] cursor-pointer pt-1">
                <input
                  type="checkbox"
                  {...register('isDefault')}
                  className="h-4 w-4 rounded border-stone-300 accent-[#F37021]"
                />
                <span>{t.addressBookPage.setDefaultCheckbox}</span>
              </label>

              <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-stone-100">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="rounded-2xl border border-stone-200 px-4 py-2.5 text-xs font-bold text-stone-600 hover:bg-stone-50 cursor-pointer"
                >
                  {t.addressBookPage.cancelBtn}
                </button>
                <button
                  type="submit"
                  disabled={saveAddressesMutation.isPending}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#231812] hover:bg-[#F37021] disabled:opacity-50 px-5 py-2.5 text-xs font-bold text-white transition cursor-pointer"
                >
                  {saveAddressesMutation.isPending && (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  )}
                  <span>{t.addressBookPage.saveBtn}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Confirm Delete Dialog */}
      <ConfirmDialog
        open={Boolean(deletingId)}
        title={t.addressBookPage.deleteConfirmTitle}
        description={t.addressBookPage.deleteConfirmDesc}
        confirmLabel={t.addressBookPage.deleteBtn}
        cancelLabel={t.addressBookPage.cancelBtn}
        isPending={saveAddressesMutation.isPending}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingId(null)}
      />
    </div>
  );
}

export default AddressBook;

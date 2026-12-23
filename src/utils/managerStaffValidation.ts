const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_REGEX = /^(?=.{9,15}$)\+?[0-9]+$/;

export interface ManagerStaffFormErrors {
  fullName?: string;
  email?: string;
  phone?: string;
  password?: string;
}

export function validateCreateManagerStaff(input: {
  fullName: string;
  email: string;
  phone?: string | null;
  password: string;
}): ManagerStaffFormErrors {
  const errors: ManagerStaffFormErrors = {};
  const fullName = input.fullName.trim();
  const email = input.email.trim();
  const phone = (input.phone ?? '').trim();

  if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Họ tên phải có từ 2 đến 100 ký tự';
  }
  if (!email || !EMAIL_REGEX.test(email)) {
    errors.email = 'Email không hợp lệ';
  }
  if (phone && !PHONE_REGEX.test(phone)) {
    errors.phone = 'Số điện thoại phải gồm 9 đến 15 ký tự số (có thể bắt đầu bằng +)';
  }
  if (!input.password || input.password.length < 8) {
    errors.password = 'Mật khẩu phải có ít nhất 8 ký tự';
  } else if (input.password.length > 128) {
    errors.password = 'Mật khẩu tối đa 128 ký tự';
  }

  return errors;
}

export function validateUpdateManagerStaff(input: {
  fullName: string;
  phone?: string | null;
}): ManagerStaffFormErrors {
  const errors: ManagerStaffFormErrors = {};
  const fullName = input.fullName.trim();
  const phone = (input.phone ?? '').trim();

  if (fullName.length < 2 || fullName.length > 100) {
    errors.fullName = 'Họ tên phải có từ 2 đến 100 ký tự';
  }
  if (phone && !PHONE_REGEX.test(phone)) {
    errors.phone = 'Số điện thoại phải gồm 9 đến 15 ký tự số (có thể bắt đầu bằng +)';
  }

  return errors;
}

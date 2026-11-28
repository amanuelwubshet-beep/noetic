/** The profile circle: letter and colour, saved on this phone. */
/** The PC app has no sign-in name yet, so the default letter is N. */
const profileName = (): string => ''

const KEY = 'noetic.avatar'
export const AVATAR_COLORS = ['#b9a8ff', '#c9f26b', '#7dd3fc', '#fca5a5', '#fcd34d']

export interface Avatar {
  letter: string
  color: string
  /** Optional custom photo, as a small JPEG data URL. */
  image?: string
}

/** Crop a picked photo to a square and shrink it, so it stays small to store. */
export function photoToDataUrl(file: File, size = 240): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const side = Math.min(img.width, img.height)
      const sx = (img.width - side) / 2
      const sy = (img.height - side) / 2
      const canvas = document.createElement('canvas')
      canvas.width = size
      canvas.height = size
      canvas.getContext('2d')!.drawImage(img, sx, sy, side, side, 0, 0, size, size)
      URL.revokeObjectURL(url)
      resolve(canvas.toDataURL('image/jpeg', 0.85))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('That picture could not be opened.'))
    }
    img.src = url
  })
}

export function loadAvatar(): Avatar {
  try {
    const raw = localStorage.getItem(KEY)
    if (raw) return JSON.parse(raw) as Avatar
  } catch {
    /* fall through to the default */
  }
  const name = profileName().trim()
  return { letter: (name[0] ?? 'N').toUpperCase(), color: AVATAR_COLORS[0] }
}

export function saveAvatar(a: Avatar): void {
  localStorage.setItem(KEY, JSON.stringify(a))
  window.dispatchEvent(new Event('noetic-avatar-change'))
}

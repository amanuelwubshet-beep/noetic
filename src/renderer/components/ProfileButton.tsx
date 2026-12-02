import { useState } from 'react'
import { Camera, X } from 'lucide-react'
import { AVATAR_COLORS, loadAvatar, photoToDataUrl, saveAvatar, type Avatar } from '../lib/avatar'

/** Round profile circle: letter or photo. Click it to change the letter, colour or picture. */
export function ProfileButton() {
  const [avatar, setAvatar] = useState<Avatar>(() => loadAvatar())
  const [editing, setEditing] = useState(false)
  return (
    <>
      <button
        onClick={() => setEditing(true)}
        aria-label="Edit profile circle"
        className="grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-cover bg-center text-sm font-bold text-[#0a0a0a] active:scale-95"
        style={avatar.image ? { backgroundImage: `url(${avatar.image})` } : { background: avatar.color }}
      >
        {!avatar.image && avatar.letter}
      </button>
      {editing && (
        <AvatarEditor
          value={avatar}
          onClose={() => setEditing(false)}
          onSave={(a) => { saveAvatar(a); setAvatar(a); setEditing(false) }}
        />
      )}
    </>
  )
}

function AvatarEditor({ value, onClose, onSave }: { value: Avatar; onClose: () => void; onSave: (a: Avatar) => void }) {
  const [letter, setLetter] = useState(value.letter)
  const [color, setColor] = useState(value.color)
  const [image, setImage] = useState<string | undefined>(value.image)
  const [photoError, setPhotoError] = useState('')
  return (
    <div className="fixed inset-0 z-50 flex items-end bg-black/60 lg:items-stretch lg:justify-end" onClick={onClose}>
      <div
        className="w-full rounded-t-[30px] bg-[#1c1c22] p-5 pb-[calc(env(safe-area-inset-bottom,0px)+24px)] lg:h-full lg:max-w-sm lg:overflow-y-auto lg:rounded-none lg:rounded-l-[30px] lg:border-l lg:border-white/10 lg:pb-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="text-[18px] font-semibold">Profile circle</div>
          <button onClick={onClose} aria-label="Close" className="grid h-9 w-9 place-items-center rounded-full bg-white/10">
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="mb-6 flex items-center gap-4">
          <div
            className="grid h-20 w-20 place-items-center overflow-hidden rounded-full bg-cover bg-center text-3xl font-bold text-[#14160c]"
            style={image ? { backgroundImage: `url(${image})` } : { background: color }}
          >
            {!image && (letter || '?')}
          </div>
          <input
            value={letter}
            maxLength={2}
            onChange={(e) => setLetter(e.target.value.slice(0, 2).toUpperCase())}
            placeholder="Letter"
            className="h-14 flex-1 rounded-2xl bg-[#101014] px-4 text-[18px] text-white outline-none placeholder:text-white/35"
          />
        </div>
        <div className="mb-4 flex gap-2">
          <label className="flex h-12 flex-1 cursor-pointer items-center justify-center gap-2 rounded-2xl bg-[#101014] text-[15px] font-medium text-white active:scale-[0.98]">
            <Camera className="h-4 w-4" /> Choose photo
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (e) => {
                const file = e.target.files?.[0]
                if (!file) return
                try {
                  setImage(await photoToDataUrl(file))
                  setPhotoError('')
                } catch (err) {
                  setPhotoError(err instanceof Error ? err.message : 'Could not use that photo.')
                }
              }}
            />
          </label>
          {image && (
            <button onClick={() => setImage(undefined)} className="h-12 rounded-2xl bg-[#101014] px-4 text-[15px] text-white/70">
              Remove
            </button>
          )}
        </div>
        {photoError && <div className="mb-2 text-[13px] text-[#ff9b9b]">{photoError}</div>}
        <div className={`mb-6 flex gap-2 ${image ? 'opacity-40' : ''}`}>
          {AVATAR_COLORS.map((c) => (
            <button
              key={c}
              onClick={() => setColor(c)}
              aria-label={`Colour ${c}`}
              className="h-10 w-10 rounded-full"
              style={{ background: c, boxShadow: color === c ? '0 0 0 3px #101014, 0 0 0 5px #ffffff' : 'none' }}
            />
          ))}
        </div>
        <button
          onClick={() => onSave({ letter: letter || 'N', color, image })}
          className="h-14 w-full rounded-2xl bg-[#9d8bf5] text-[16px] font-semibold text-white active:scale-[0.98]"
        >
          Save
        </button>
      </div>
    </div>
  )
}

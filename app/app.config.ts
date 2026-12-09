// Squirrel theme: Honey is a light primary, so solid buttons use Pine text.
const sticker = 'border-[2.5px] border-pine-500 font-bold shadow-[0_4px_0_var(--color-pine-500)] active:translate-y-[3px] active:shadow-[0_1px_0_var(--color-pine-500)] transition-[transform,box-shadow,background-color]'

export default defineAppConfig({
  ui: {
    colors: {
      primary: 'honey',
      secondary: 'lake',
      success: 'leaf',
      info: 'lake',
      warning: 'pumpkin',
      error: 'tomato',
      neutral: 'pine',
    },
    button: {
      slots: { base: 'rounded-2xl' },
      variants: { size: { xl: { base: 'min-h-13 px-5 text-base' } } },
      compoundVariants: [
        { color: 'primary', variant: 'solid', class: `${sticker} bg-honey-500 text-pine-500 hover:bg-honey-400 active:bg-honey-600 disabled:bg-honey-200` },
        { color: 'primary', variant: 'outline', class: `${sticker} bg-white text-pine-500 ring-0 hover:bg-honey-50` },
        { color: 'error', variant: 'solid', class: `${sticker} bg-tomato-500 text-white hover:bg-tomato-600` },
        { color: 'error', variant: 'outline', class: `${sticker} bg-white text-tomato-800 ring-0 hover:bg-tomato-50` },
      ],
    },
    input: {
      slots: { base: 'rounded-2xl' },
      variants: {
        variant: { outline: 'bg-white text-pine-500 ring-0 border-[2.5px] border-pine-500 focus-visible:ring-3 focus-visible:ring-lake-500' },
        size: { xl: { base: 'min-h-13 px-4 text-base' } },
      },
    },
  },
})

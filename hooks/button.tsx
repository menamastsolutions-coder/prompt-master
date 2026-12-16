import type { ClientModule } from 'claude-code'

// Drawn inside the BesidePrompt cell; a press posts to the hooks module.
const PromptMasterButton: ClientModule = (_props, surface) => {
  const { Box, Text } = surface.elements

  surface.onPointer(e => {
    if (e.type === 'up' && e.button === 'left') {
      surface.post({ action: 'improve' })
    }
  })

  return (
    <Box borderStyle="round" paddingX={1}>
      <Text bold>✨ Prompt Master</Text>
    </Box>
  )
}

export default PromptMasterButton

%% Class Diagram of the System
classDiagram
class ApplicationConfig
<<interface>> ApplicationConfig
ApplicationConfig : + rootPath string
ApplicationConfig : + task string
ApplicationConfig : + provider LlmProvider
ApplicationConfig : + openai OpenAiSettings / null
ApplicationConfig : + bedrock BedrockSettings / null
ApplicationConfig : + maxIterations number
ApplicationConfig : + maxFilesPerRequest number
ApplicationConfig : + maxFiles number
ApplicationConfig : + maxFileBytes number
ApplicationConfig : + maxSchemaChars number
ApplicationConfig : + maxContextChars number
ApplicationConfig : + maxOutputTokens number
ApplicationConfig : + verbose boolean
class ConversationMessage
<<interface>> ConversationMessage
ConversationMessage : + role ConversationRole
ConversationMessage : + text string
class LanguageModelClient
<<interface>> LanguageModelClient
LanguageModelClient : + complete(system string, messages readonly ConversationMessage) Promise~string~
class TaskOrchestrator
TaskOrchestrator : + run(schema string) Promise~DiagramModel~
class BedrockModelClient
BedrockModelClient : + complete(system string, messages readonly ConversationMessage) Promise~string~
class OpenAiModelClient
OpenAiModelClient : + complete(system string, messages readonly ConversationMessage) Promise~string~
class DiagramModel
<<interface>> DiagramModel
class PromptComposer
PromptComposer : + systemPrompt(maxFilesPerRequest number) string
PromptComposer : + initialUserMessage(schema string, task string) string
PromptComposer : + fileContentsMessage(files readonly ProvidedFile) string
PromptComposer : + problemsMessage(failed readonly FailedFile, alreadyProvided readonly string) string
PromptComposer : + repairMessage(parseError string) string
class ModelResponseParser
ModelResponseParser : + parse(rawText string) ParseResult
TaskOrchestrator ..> LanguageModelClient
TaskOrchestrator ..> PromptComposer
TaskOrchestrator ..> ModelResponseParser
LanguageModelClient <|.. BedrockModelClient
LanguageModelClient <|.. OpenAiModelClient

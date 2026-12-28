using UnrealBuildTool;

public class HollowMeridianEditorTarget : TargetRules
{
	public HollowMeridianEditorTarget(TargetInfo Target) : base(Target)
	{
		Type = TargetType.Editor;
		DefaultBuildSettings = BuildSettingsVersion.Latest;
		IncludeOrderVersion = EngineIncludeOrderVersion.Latest;
		ExtraModuleNames.Add("HollowMeridian");
	}
}
